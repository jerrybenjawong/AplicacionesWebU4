import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import request from 'supertest';
import { createApp } from '../src/app.js';

function matches(document, filter) {
  if (filter.$text) {
    const search = filter.$text.$search.toLowerCase();
    return `${document.title} ${document.brand || ''} ${document.category}`.toLowerCase().includes(search);
  }
  if (filter.category !== undefined && document.category !== filter.category) return false;
  if (filter._id !== undefined && String(document._id) !== String(filter._id)) return false;
  return true;
}

function createMemoryCollection(initial = []) {
  const documents = initial;
  return {
    find(filter = {}) {
      let sortSpec = {};
      let skipCount = 0;
      let limitCount = Infinity;
      return {
        sort(spec) { sortSpec = spec; return this; },
        skip(value) { skipCount = value; return this; },
        limit(value) { limitCount = value; return this; },
        async toArray() {
          return documents.filter((document) => matches(document, filter))
            .sort((a, b) => String(a.title).localeCompare(String(b.title)) * (sortSpec.title || 1))
            .slice(skipCount, skipCount + limitCount).map((document) => ({ ...document }));
        },
      };
    },
    async countDocuments(filter = {}) { return documents.filter((document) => matches(document, filter)).length; },
    async findOne(filter) {
      const found = documents.find((document) => matches(document, filter));
      return found ? { ...found } : null;
    },
    async insertOne(document) {
      const saved = { ...document, _id: new ObjectId() };
      documents.push(saved);
      return { insertedId: saved._id };
    },
    async findOneAndUpdate(filter, update) {
      const document = documents.find((item) => matches(item, filter));
      if (!document) return null;
      Object.assign(document, update.$set);
      return { ...document };
    },
    async deleteOne(filter) {
      const index = documents.findIndex((item) => matches(item, filter));
      if (index < 0) return { deletedCount: 0 };
      documents.splice(index, 1);
      return { deletedCount: 1 };
    },
  };
}

const initialProducts = [{
  _id: new ObjectId(), sku: 'T-1', title: 'Demo Phone', description: 'Test item',
  category: 'smartphones', price: 50, rating: 4.5, stock: 4, brand: 'Demo',
  thumbnail: '/phone.png', images: [], reviews: [],
}];
const documents = initialProducts;
const collection = createMemoryCollection(documents);
const key = 'test-only-admin-secret';
const records = [];
const logger = { info: (line) => records.push(line), error: (line) => records.push(line) };
let pingFails = false;
const app = createApp({
  collection,
  ping: async () => { if (pingFails) throw new Error('private database detail'); },
  env: { NODE_ENV: 'test', CORS_ORIGIN: 'https://frontendjerrywebu4.netlify.app', ADMIN_API_KEY: key },
  logger,
});

test('health ejecuta ping y devuelve el contrato esperado', async () => {
  const response = await request(app).get('/health').expect(200);
  assert.equal(response.body.status, 'ok');
  assert.equal(response.body.database, 'connected');
  assert.ok(response.body.uptime >= 0);
  assert.ok(Number.isFinite(Date.parse(response.body.timestamp)));
});

test('listado, búsqueda y categoría conservan el contrato que consume Vue', async () => {
  const list = await request(app).get('/api/products?limit=1').expect(200);
  assert.equal(list.body.total, 1);
  assert.equal(list.body.products[0].title, 'Demo Phone');
  assert.equal(list.body.products[0].price, 50);
  assert.equal(list.body.products[0].id, String(initialProducts[0]._id));

  const search = await request(app).get('/api/products/search?q=phone').expect(200);
  assert.equal(search.body.products.length, 1);
  const category = await request(app).get('/api/products/category/smartphones').expect(200);
  assert.equal(category.body.total, 1);
});

test('CRUD requiere clave y permite crear, leer, actualizar y borrar', async () => {
  await request(app).post('/api/products').send({ title: 'Unauthorized', category: 'tablets' }).expect(401);
  await request(app).post('/api/products').set('Authorization', `Bearer ${key}`)
    .send({ title: 42, category: 'tablets' }).expect(400);

  const created = await request(app).post('/api/products').set('Authorization', `Bearer ${key}`)
    .send({ title: 'New Tablet', category: 'tablets', price: 250, images: ['/tablet.png'] }).expect(201);
  assert.equal(created.body.title, 'New Tablet');
  assert.deepEqual(created.body.images, ['/tablet.png']);

  await request(app).get(`/api/products/${created.body.id}`).expect(200);
  const updated = await request(app).patch(`/api/products/${created.body.id}`)
    .set('Authorization', `Bearer ${key}`).send({ price: 225 }).expect(200);
  assert.equal(updated.body.price, 225);

  await request(app).delete(`/api/products/${created.body.id}`)
    .set('Authorization', `Bearer ${key}`).expect(204);
  await request(app).get(`/api/products/${created.body.id}`).expect(404);
});

test('rechaza CORS ajeno y no registra autorización ni cookies', async () => {
  await request(app).get('/health').set('Origin', 'https://sitio-ajeno.example')
    .set('Authorization', 'Bearer do-not-log-this').set('Cookie', 'sid=do-not-log-this').expect(403);
  const serializedLogs = records.join('\n');
  assert.doesNotMatch(serializedLogs, /do-not-log-this|authorization|cookie/i);
  const requestLog = records.map((line) => JSON.parse(line)).find((entry) => entry.event === 'http_request');
  assert.equal(requestLog.method, 'GET');
  assert.equal(requestLog.path, '/health');
  assert.ok(Number.isFinite(requestLog.duration_ms));
  assert.ok(requestLog.timestamp);
});

test('producción exige orígenes HTTPS exactos y excluye localhost', async () => {
  assert.throws(() => createApp({
    collection,
    env: { NODE_ENV: 'production', CORS_ORIGIN: 'http://frontendjerrywebu4.netlify.app' },
    logger,
  }), /HTTPS exactos/);
  const productionApp = createApp({
    collection,
    env: { NODE_ENV: 'production', CORS_ORIGIN: 'https://frontendjerrywebu4.netlify.app' },
    logger,
  });
  await request(productionApp).get('/health').set('Origin', 'http://localhost:5173').expect(403);
});

test('health devuelve 503 cuando Atlas no responde al ping', async () => {
  pingFails = true;
  try {
    const response = await request(app).get('/health').expect(503);
    assert.equal(response.body.database, 'unavailable');
  } finally {
    pingFails = false;
  }
});
