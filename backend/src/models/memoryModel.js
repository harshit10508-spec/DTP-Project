import { randomBytes } from 'node:crypto';

const registeredModels = new Set();

function clone(value) {
  if (value instanceof Date) return new Date(value);
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') {
    const copy = {};
    for (const [key, nested] of Object.entries(value)) copy[key] = clone(nested);
    return copy;
  }
  return value;
}

function mergeDefaults(defaults, values) {
  const resolved = {};
  for (const [key, value] of Object.entries(defaults || {})) {
    resolved[key] = typeof value === 'function' ? value() : clone(value);
  }
  for (const [key, value] of Object.entries(values || {})) {
    if (
      resolved[key] &&
      value &&
      typeof resolved[key] === 'object' &&
      typeof value === 'object' &&
      !Array.isArray(resolved[key]) &&
      !Array.isArray(value) &&
      !(resolved[key] instanceof Date) &&
      !(value instanceof Date)
    ) {
      resolved[key] = { ...resolved[key], ...clone(value) };
    } else {
      resolved[key] = clone(value);
    }
  }
  return resolved;
}

function valueAtPath(value, path) {
  return path.split('.').reduce((result, part) => result?.[part], value);
}

function comparable(value) {
  return value instanceof Date ? value.getTime() : value;
}

function matches(document, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((part) => matches(document, part));
    if (key === '$and') return expected.every((part) => matches(document, part));

    const actual = valueAtPath(document, key);
    if (expected instanceof RegExp) return expected.test(String(actual ?? ''));
    if (expected && typeof expected === 'object' && !(expected instanceof Date) && !Array.isArray(expected)) {
      return Object.entries(expected).every(([operator, operand]) => {
        const left = comparable(actual);
        const right = comparable(operand);
        if (operator === '$gte') return left >= right;
        if (operator === '$gt') return left > right;
        if (operator === '$lte') return left <= right;
        if (operator === '$lt') return left < right;
        if (operator === '$in') return operand.some((item) => item === actual);
        if (operator === '$nin') return operand.every((item) => item !== actual);
        if (operator === '$ne') return actual !== operand;
        if (operator === '$exists') return (actual !== undefined) === operand;
        return false;
      });
    }
    return actual === expected;
  });
}

function isoWeek(date) {
  const value = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1));
  return Math.ceil(((value - yearStart) / 86400000 + 1) / 7);
}

function dateString(dateValue, format) {
  const date = new Date(dateValue);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  if (format === '%Y-%m') return `${year}-${month}`;
  if (format === '%Y-W%V') return `${year}-W${String(isoWeek(date)).padStart(2, '0')}`;
  if (format === '%Y-%m-%d %H:00') {
    return `${year}-${month}-${day} ${String(date.getUTCHours()).padStart(2, '0')}:00`;
  }
  return `${year}-${month}-${day}`;
}

function evaluate(document, expression) {
  if (typeof expression === 'string' && expression.startsWith('$')) {
    return valueAtPath(document, expression.slice(1));
  }
  if (expression instanceof Date || expression === null || typeof expression !== 'object') {
    return expression;
  }
  if (Array.isArray(expression)) return expression.map((item) => evaluate(document, item));
  if (expression.$dateToString) {
    return dateString(
      evaluate(document, expression.$dateToString.date),
      expression.$dateToString.format
    );
  }
  if (expression.$round) {
    const [value, places = 0] = expression.$round.map((item) => evaluate(document, item));
    const factor = 10 ** places;
    return Math.round((value + Number.EPSILON) * factor) / factor;
  }
  if (expression.$divide) {
    const [left, right] = expression.$divide.map((item) => evaluate(document, item));
    return left / right;
  }
  const result = {};
  for (const [key, nested] of Object.entries(expression)) {
    result[key] = evaluate(document, nested);
  }
  return result;
}

function aggregateDocuments(documents, pipeline) {
  let result = documents.map(clone);
  for (const stage of pipeline) {
    if (stage.$match) {
      result = result.filter((document) => matches(document, stage.$match));
    } else if (stage.$group) {
      const groups = new Map();
      for (const document of result) {
        const id = evaluate(document, stage.$group._id);
        const key = JSON.stringify(id);
        if (!groups.has(key)) {
          const group = { _id: id };
          for (const [field, operation] of Object.entries(stage.$group)) {
            if (field !== '_id') group[field] = operation.$sum === 1 ? 0 : null;
          }
          groups.set(key, { value: group, sums: {}, counts: {} });
        }
        const state = groups.get(key);
        for (const [field, operation] of Object.entries(stage.$group)) {
          if (field === '_id') continue;
          const [operator, expression] = Object.entries(operation)[0];
          const value = evaluate(document, expression);
          if (operator === '$sum') {
            state.value[field] += value;
          } else if (operator === '$avg') {
            state.value[field] = (state.value[field] || 0) + value;
            state.sums[field] = (state.sums[field] || 0) + value;
            state.counts[field] = (state.counts[field] || 0) + 1;
          } else if (operator === '$min') {
            state.value[field] = state.value[field] === null
              ? value
              : Math.min(state.value[field], value);
          } else if (operator === '$max') {
            const old = state.value[field];
            state.value[field] = old === null
              ? value
              : old instanceof Date && value instanceof Date
              ? (old > value ? old : value)
              : Math.max(old, value);
          }
        }
      }
      result = Array.from(groups.values(), ({ value, sums, counts }) => {
        for (const field of Object.keys(sums)) value[field] = sums[field] / counts[field];
        return value;
      });
    } else if (stage.$sort) {
      const entries = Object.entries(stage.$sort);
      result.sort((left, right) => {
        for (const [field, direction] of entries) {
          const a = comparable(valueAtPath(left, field));
          const b = comparable(valueAtPath(right, field));
          if (a < b) return -direction;
          if (a > b) return direction;
        }
        return 0;
      });
    } else if (stage.$project) {
      result = result.map((document) => {
        const projected = {};
        for (const [field, expression] of Object.entries(stage.$project)) {
          if (expression === 0) continue;
          projected[field] = expression === 1
            ? valueAtPath(document, field)
            : evaluate(document, expression);
        }
        if (stage.$project._id !== 0 && projected._id === undefined) {
          projected._id = document._id;
        }
        return projected;
      });
    } else {
      throw new Error(`Unsupported in-memory aggregation stage: ${Object.keys(stage)[0]}`);
    }
  }
  return result;
}

function makeValidationError(messages) {
  const error = new Error(Object.values(messages).join(', '));
  error.name = 'ValidationError';
  error.errors = Object.fromEntries(
    Object.entries(messages).map(([field, message]) => [field, { message }])
  );
  return error;
}

export class MemoryDocument {
  constructor(model, values, includeHidden = []) {
    Object.defineProperty(this, '_model', { value: model });
    Object.defineProperty(this, '_includeHidden', { value: new Set(includeHidden) });
    Object.assign(this, clone(values));
  }

  toObject() {
    return clone(Object.fromEntries(
      Object.entries(this).filter(([key]) => !key.startsWith('__'))
    ));
  }

  toJSON() {
    const result = this.toObject();
    for (const field of this._model.hiddenFields || []) {
      if (!this._includeHidden.has(field)) delete result[field];
    }
    return result;
  }

  toSafeObject() {
    const result = this.toObject();
    for (const field of this._model.hiddenFields || []) delete result[field];
    return result;
  }

  async comparePassword(candidate) {
    if (typeof this._model.comparePassword !== 'function') {
      throw new Error('Password comparison is not supported by this model.');
    }
    return this._model.comparePassword(this, candidate);
  }

  async save() {
    return this._model.saveDocument(this);
  }

  async deleteOne() {
    this._model.store.delete(this._id);
  }
}

class MemoryQuery {
  constructor(model, operation, filter = {}, update = null) {
    this.model = model;
    this.operation = operation;
    this.filter = filter;
    this.update = update;
    this.sortSpec = null;
    this.skipCount = 0;
    this.limitCount = Infinity;
    this.populateSpecs = [];
    this.selectedFields = null;
    this.includeHidden = new Set();
    this.asLean = false;
  }

  sort(spec) { this.sortSpec = spec; return this; }
  skip(count) { this.skipCount = count; return this; }
  limit(count) { this.limitCount = count; return this; }
  populate(path, fields) { this.populateSpecs.push({ path, fields }); return this; }
  lean() { this.asLean = true; return this; }
  select(fields) {
    const selected = String(fields).split(/\s+/).filter(Boolean);
    this.selectedFields = selected.filter((field) => !field.startsWith('+') && !field.startsWith('-'));
    for (const field of selected) {
      if (field.startsWith('+')) this.includeHidden.add(field.slice(1));
    }
    return this;
  }

  async execute() {
    const records = [...this.model.store.values()];
    if (this.operation === 'update') {
      const record = records.find((item) => matches(item, this.filter));
      if (!record) return null;
      Object.assign(record, clone(this.update));
      if (this.model.timestamps === true) record.updatedAt = new Date();
      return this.asLean ? clone(record) : new MemoryDocument(this.model, record, this.includeHidden);
    }

    let matchesFound = records.filter((item) =>
      this.operation === 'byId' ? item._id === this.filter._id : matches(item, this.filter)
    );
    if (this.operation === 'one' || this.operation === 'byId') {
      matchesFound = matchesFound.slice(0, 1);
    }
    if (this.sortSpec) {
      const sortEntries = Object.entries(this.sortSpec);
      matchesFound.sort((left, right) => {
        for (const [path, direction] of sortEntries) {
          const a = comparable(valueAtPath(left, path));
          const b = comparable(valueAtPath(right, path));
          if (a < b) return -direction;
          if (a > b) return direction;
        }
        return 0;
      });
    }
    matchesFound = matchesFound.slice(this.skipCount, this.skipCount + this.limitCount);

    const output = [];
    for (const record of matchesFound) {
      const document = clone(record);
      await this.populateDocument(document);
      this.applySelection(document);
      output.push(this.asLean
        ? document
        : new MemoryDocument(this.model, document, this.includeHidden));
    }
    return this.operation === 'one' || this.operation === 'byId' ? output[0] || null : output;
  }

  async populateDocument(document) {
    for (const spec of this.populateSpecs) {
      const reference = this.model.references?.[spec.path];
      const id = document[spec.path];
      if (!reference || !id || typeof id === 'object') continue;
      const related = reference.model.store.get(id);
      if (!related) {
        document[spec.path] = null;
        continue;
      }
      const selected = spec.fields
        ? String(spec.fields).split(/\s+/).filter(Boolean)
        : null;
      const populated = selected
        ? Object.fromEntries(Object.entries(related).filter(([key]) => key === '_id' || selected.includes(key)))
        : clone(related);
      for (const hidden of reference.model.hiddenFields || []) delete populated[hidden];
      document[spec.path] = populated;
    }
  }

  applySelection(document) {
    if (this.asLean) {
      for (const field of this.model.hiddenFields || []) {
        if (!this.includeHidden.has(field)) delete document[field];
      }
    }
    if (this.selectedFields?.length) {
      const allowed = new Set(['_id', ...this.selectedFields, ...this.includeHidden]);
      for (const key of Object.keys(document)) {
        if (!allowed.has(key)) delete document[key];
      }
    }
  }

  then(resolve, reject) { return this.execute().then(resolve, reject); }
  catch(reject) { return this.execute().catch(reject); }
}

export class MemoryModel {
  static get store() {
    if (!Object.prototype.hasOwnProperty.call(this, '_records')) {
      Object.defineProperty(this, '_records', { value: new Map(), writable: true });
      registeredModels.add(this);
    }
    return this._records;
  }

  static get timestamps() { return true; }

  static async prepare(values) { return values; }

  static async comparePassword() {
    throw new Error('Password comparison is not supported by this model.');
  }

  static validate(_values) {}

  static async saveDocument(document) {
    const values = document.toObject();
    const existing = this.store.get(values._id);
    if (!values._id) values._id = randomBytes(12).toString('hex');
    if (this.timestamps) {
      values.createdAt = values.createdAt || existing?.createdAt || new Date();
      if (this.timestamps === true) values.updatedAt = new Date();
    }
    await this.prepare(values, existing);
    this.validate(values);

    for (const field of this.uniqueFields || []) {
      const duplicate = [...this.store.values()].find(
        (item) => item[field] === values[field] && item._id !== values._id
      );
      if (duplicate) {
        const error = new Error(`Duplicate value for ${field}`);
        error.code = 11000;
        error.keyPattern = { [field]: 1 };
        throw error;
      }
    }

    this.store.set(values._id, clone(values));
    for (const key of Object.keys(document)) {
      if (!key.startsWith('__')) delete document[key];
    }
    Object.assign(document, clone(values));
    return document;
  }

  static async create(values) {
    const now = new Date();
    const data = {
      ...mergeDefaults(this.defaults, values),
      _id: values?._id || randomBytes(12).toString('hex'),
    };
    if (this.timestamps) {
      data.createdAt = data.createdAt || now;
      if (this.timestamps === true) data.updatedAt = data.updatedAt || now;
    }
    const document = new MemoryDocument(this, data);
    await document.save();
    return document;
  }

  static async insertMany(values) {
    return Promise.all(values.map((value) => this.create(value)));
  }

  static find(filter = {}) { return new MemoryQuery(this, 'many', filter); }
  static findOne(filter = {}) { return new MemoryQuery(this, 'one', filter); }
  static findById(id) { return new MemoryQuery(this, 'byId', { _id: String(id) }); }
  static findOneAndUpdate(filter, update) { return new MemoryQuery(this, 'update', filter, update); }
  static findByIdAndUpdate(id, update) {
    return this.findOneAndUpdate({ _id: String(id) }, update);
  }
  static findOneAndDelete(filter) {
    const record = [...this.store.values()].find((item) => matches(item, filter));
    if (!record) return null;
    this.store.delete(record._id);
    return new MemoryDocument(this, record);
  }
  static async deleteMany(filter = {}) {
    let deletedCount = 0;
    for (const record of this.store.values()) {
      if (matches(record, filter)) {
        this.store.delete(record._id);
        deletedCount += 1;
      }
    }
    return { deletedCount };
  }
  static async updateMany(filter = {}, update = {}) {
    let modifiedCount = 0;
    for (const record of this.store.values()) {
      if (!matches(record, filter)) continue;
      Object.assign(record, clone(update));
      if (this.timestamps === true) record.updatedAt = new Date();
      modifiedCount += 1;
    }
    return { modifiedCount };
  }
  static async countDocuments(filter = {}) {
    return [...this.store.values()].filter((item) => matches(item, filter)).length;
  }
  static async aggregate(pipeline = []) {
    return aggregateDocuments([...this.store.values()], pipeline);
  }
  static clear() { this.store.clear(); }
}

export function clearAllMemoryStores() {
  for (const model of registeredModels) model.clear();
}

export function isValidId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

export function validationError(messages) {
  return makeValidationError(messages);
}
