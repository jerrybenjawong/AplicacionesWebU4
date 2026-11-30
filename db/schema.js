// Ejecutar con mongosh "$MIGRATION_MONGODB_URI" --file db/schema.js
const catalog = db.getSiblingDB('catalogo');
const collectionName = 'products';
if (!catalog.getCollectionNames().includes(collectionName)) {
  catalog.createCollection(collectionName);
}

catalog.runCommand({
  collMod: collectionName,
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['title', 'category'],
      properties: {
        sku: { bsonType: 'string' },
        title: { bsonType: 'string', minLength: 1, maxLength: 500 },
        description: { bsonType: 'string', maxLength: 8000 },
        category: { bsonType: 'string', minLength: 1, maxLength: 500 },
        price: { bsonType: ['double', 'int', 'long', 'decimal'], minimum: 0 },
        rating: { bsonType: ['double', 'int', 'long', 'decimal'], minimum: 0, maximum: 5 },
        stock: { bsonType: ['double', 'int', 'long', 'decimal'], minimum: 0 },
        brand: { bsonType: 'string', maxLength: 500 },
        thumbnail: { bsonType: 'string', maxLength: 500 },
        images: { bsonType: 'array' },
        reviews: { bsonType: 'array' },
        createdAt: { bsonType: 'date' },
        updatedAt: { bsonType: 'date' },
      },
    },
  },
  validationLevel: 'moderate',
});

catalog.products.createIndex({ sku: 1 }, { name: 'products_sku_unique_idx', unique: true, sparse: true });
catalog.products.createIndex({ category: 1, title: 1 }, { name: 'products_category_title_idx' });
catalog.products.createIndex({ price: 1 }, { name: 'products_price_idx' });
catalog.products.createIndex({ rating: -1 }, { name: 'products_rating_idx' });
catalog.products.createIndex({ title: 'text', brand: 'text', category: 'text' }, { name: 'products_search_text_idx' });

print('Colección products, validador e índices listos.');
