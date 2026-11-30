import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';

const writableFields = new Set([
  'title', 'description', 'category', 'price', 'rating', 'stock', 'brand',
  'thumbnail', 'images', 'reviews', 'sku',
]);
const jsonFields = new Set(['images', 'reviews']);
const numericFields = new Set(['price', 'rating', 'stock']);

function configuredOrigins(value = '') {
  return value.split(',').map((origin) => origin.trim()).filter(Boolean);
}

function toProduct(document) {
  if (!document) return document;
  const { _id, ...product } = document;
  return {
    ...product,
    id: String(_id),
    price: Number(product.price ?? 0),
    rating: Number(product.rating ?? 0),
    stock: Number(product.stock ?? 0),
  };
}

function toIdFilter(rawId) {
  if (!rawId || rawId.length > 64) return null;
  return { _id: ObjectId.isValid(rawId) && rawId.length === 24 ? new ObjectId(rawId) : rawId };
}

function validateProduct(body, { creating = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'El cuerpo debe ser un objeto JSON.';
  if (Object.keys(body).some((key) => !writableFields.has(key))) return 'Hay campos no admitidos.';
  if (creating && (
    typeof body.title !== 'string' || !body.title.trim() ||
    typeof body.category !== 'string' || !body.category.trim()
  )) return 'title y category son obligatorios.';
  for (const [key, value] of Object.entries(body)) {
    if (numericFields.has(key) && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      return `${key} debe ser un número no negativo.`;
    }
    if (jsonFields.has(key) && !Array.isArray(value)) return `${key} debe ser una lista.`;
    if (typeof value === 'string' && value.length > (key === 'description' ? 8_000 : 500)) {
      return `${key} supera la longitud permitida.`;
    }
  }
  if (body.rating !== undefined && Number(body.rating) > 5) return 'rating no puede superar 5.';
  return null;
}

function adminOnly(expectedKey) {
  return (req, res, next) => {
    const supplied = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] || '';
    const expected = expectedKey || '';
    const suppliedBuffer = Buffer.from(supplied);
    const expectedBuffer = Buffer.from(expected);
    const valid = expected.length > 0 && suppliedBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(suppliedBuffer, expectedBuffer);
    if (!valid) return res.status(401).json({ error: 'Se requiere una credencial administrativa válida.' });
    next();
  };
}

function pagination(query) {
  const parsedLimit = Number.parseInt(query.limit, 10);
  const parsedSkip = Number.parseInt(query.skip, 10);
  return {
    limit: Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 12,
    skip: Number.isFinite(parsedSkip) ? Math.max(parsedSkip, 0) : 0,
  };
}

export function createApp({ collection, ping = async () => {}, env = process.env, logger = console } = {}) {
  if (!collection) throw new Error('Se requiere la colección MongoDB products.');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(compression());

  app.use((req, res, next) => {
    const started = process.hrtime.bigint();
    res.once('finish', () => {
      logger.info(JSON.stringify({
        level: 'info', event: 'http_request', method: req.method, path: req.path,
        status: res.statusCode,
        duration_ms: Number(process.hrtime.bigint() - started) / 1e6,
        timestamp: new Date().toISOString(),
      }));
    });
    next();
  });

  const origins = configuredOrigins(env.CORS_ORIGIN);
  if (env.NODE_ENV === 'production') {
    for (const origin of origins) {
      let parsedOrigin;
      try { parsedOrigin = new URL(origin); } catch {
        throw new Error('CORS_ORIGIN debe contener orígenes HTTPS válidos.');
      }
      if (parsedOrigin.protocol !== 'https:' || parsedOrigin.origin !== origin) {
        throw new Error('CORS_ORIGIN solo admite orígenes HTTPS exactos en producción.');
      }
    }
  } else {
    origins.push('http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173');
  }
  app.use(cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed'));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  }));
  app.use(express.json({ limit: '64kb' }));

  app.get('/health', async (_req, res) => {
    try {
      await ping();
      return res.status(200).json({
        status: 'ok', database: 'connected', uptime: process.uptime(), timestamp: new Date().toISOString(),
      });
    } catch {
      return res.status(503).json({
        status: 'error', database: 'unavailable', uptime: process.uptime(), timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/api/products/search', async (req, res, next) => {
    try {
      const { limit, skip } = pagination(req.query);
      const query = String(req.query.q || '').trim().slice(0, 100);
      const filter = query ? { $text: { $search: query } } : {};
      const [products, total] = await Promise.all([
        collection.find(filter).sort({ title: 1 }).skip(skip).limit(limit).toArray(),
        collection.countDocuments(filter),
      ]);
      res.json({ products: products.map(toProduct), total, skip, limit });
    } catch (error) { next(error); }
  });

  app.get('/api/products/category/:category', async (req, res, next) => {
    try {
      const { limit, skip } = pagination(req.query);
      const filter = { category: req.params.category };
      const [products, total] = await Promise.all([
        collection.find(filter).sort({ title: 1 }).skip(skip).limit(limit).toArray(),
        collection.countDocuments(filter),
      ]);
      res.json({ products: products.map(toProduct), total, skip, limit });
    } catch (error) { next(error); }
  });

  app.get('/api/products', async (req, res, next) => {
    try {
      const { limit, skip } = pagination(req.query);
      const [products, total] = await Promise.all([
        collection.find({}).sort({ title: 1 }).skip(skip).limit(limit).toArray(),
        collection.countDocuments({}),
      ]);
      res.json({ products: products.map(toProduct), total, skip, limit });
    } catch (error) { next(error); }
  });

  app.get('/api/products/:id', async (req, res, next) => {
    const filter = toIdFilter(req.params.id);
    if (!filter) return res.status(400).json({ error: 'ID no válido.' });
    try {
      const product = await collection.findOne(filter);
      if (!product) return res.status(404).json({ error: 'Producto no encontrado.' });
      res.json(toProduct(product));
    } catch (error) { next(error); }
  });

  const requireAdmin = adminOnly(env.ADMIN_API_KEY);
  app.post('/api/products', requireAdmin, async (req, res, next) => {
    const invalid = validateProduct(req.body, { creating: true });
    if (invalid) return res.status(400).json({ error: invalid });
    try {
      const document = { ...req.body, createdAt: new Date(), updatedAt: new Date() };
      const result = await collection.insertOne(document);
      res.status(201).json(toProduct({ ...document, _id: result.insertedId }));
    } catch (error) { next(error); }
  });

  app.patch('/api/products/:id', requireAdmin, async (req, res, next) => {
    const invalid = validateProduct(req.body);
    if (invalid) return res.status(400).json({ error: invalid });
    if (!Object.keys(req.body).length) return res.status(400).json({ error: 'Indica al menos un campo para actualizar.' });
    const filter = toIdFilter(req.params.id);
    if (!filter) return res.status(400).json({ error: 'ID no válido.' });
    try {
      const product = await collection.findOneAndUpdate(
        filter,
        { $set: { ...req.body, updatedAt: new Date() } },
        { returnDocument: 'after', includeResultMetadata: false },
      );
      if (!product) return res.status(404).json({ error: 'Producto no encontrado.' });
      res.json(toProduct(product));
    } catch (error) { next(error); }
  });

  app.delete('/api/products/:id', requireAdmin, async (req, res, next) => {
    const filter = toIdFilter(req.params.id);
    if (!filter) return res.status(400).json({ error: 'ID no válido.' });
    try {
      const result = await collection.deleteOne(filter);
      if (!result.deletedCount) return res.status(404).json({ error: 'Producto no encontrado.' });
      res.status(204).end();
    } catch (error) { next(error); }
  });

  app.use((_req, res) => res.status(404).json({ error: 'Recurso no encontrado.' }));
  app.use((error, _req, res, _next) => {
    // Nunca se imprimen mensajes del driver, cuerpos, cookies ni cabeceras.
    logger.error(JSON.stringify({
      level: 'error', event: 'http_error', status: error.message === 'Origin not allowed' ? 403 : 500,
      timestamp: new Date().toISOString(),
    }));
    if (res.headersSent) return;
    if (error.message === 'Origin not allowed') return res.status(403).json({ error: 'Origen no permitido.' });
    if (error instanceof SyntaxError && 'body' in error) return res.status(400).json({ error: 'JSON no válido.' });
    res.status(500).json({ error: 'Error interno del servidor.' });
  });
  return app;
}
