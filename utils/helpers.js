const AppError = require('./AppError');

const isValidId = (id) => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);

const assertValidId = (id, label = 'ID') => {
  if (!isValidId(id)) throw new AppError(`Invalid ${label}`, 400);
};

/**
 * Strictly parse a numeric field.
 * opts: { integer, min (>=), gt (>) }
 */
const toNumber = (value, field, opts = {}) => {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    typeof value === 'object' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    throw new AppError(`${field} must be a valid number`, 400);
  }
  const n = Number(value);
  if (!Number.isFinite(n)) throw new AppError(`${field} must be a valid number`, 400);
  if (opts.integer && !Number.isInteger(n)) throw new AppError(`${field} must be an integer`, 400);
  if (opts.gt !== undefined && !(n > opts.gt)) throw new AppError(`${field} must be greater than ${opts.gt}`, 400);
  if (opts.min !== undefined && n < opts.min) throw new AppError(`${field} cannot be less than ${opts.min}`, 400);
  return n;
};

const getPagination = (query) => {
  const page = query.page !== undefined ? toNumber(query.page, 'page', { integer: true, min: 1 }) : 1;
  let limit = query.limit !== undefined ? toNumber(query.limit, 'limit', { integer: true, min: 1 }) : 10;
  limit = Math.min(limit, 100);
  return { page, limit, skip: (page - 1) * limit };
};

const paginationMeta = (total, page, limit) => ({
  total,
  page,
  limit,
  totalPages: Math.ceil(total / limit) || 0,
  hasNext: page * limit < total,
  hasPrev: page > 1,
});

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseDate = (value, field, endOfDay = false) => {
  const str = String(value);
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(str) && endOfDay ? `${str}T23:59:59.999Z` : str);
  if (Number.isNaN(d.getTime())) throw new AppError(`${field} must be a valid date`, 400);
  return d;
};

module.exports = { isValidId, assertValidId, toNumber, getPagination, paginationMeta, escapeRegex, parseDate };
