// Ejecutar después del esquema con mongosh "$MIGRATION_MONGODB_URI" --file db/seed.js.
const catalog = db.getSiblingDB('catalogo');
const products = [
  { sku: 'DEMO-PHONE-001', title: 'Aurora X1', description: 'Teléfono inteligente con pantalla OLED y cámara de alta resolución.', category: 'smartphones', price: 699, rating: 4.6, stock: 24, brand: 'Aurora', thumbnail: 'https://cdn.dummyjson.com/product-images/smartphones/iphone-5/thumbnail.webp', images: ['https://cdn.dummyjson.com/product-images/smartphones/iphone-5/1.webp'], reviews: [] },
  { sku: 'DEMO-PHONE-002', title: 'Aurora Mini', description: 'Teléfono compacto para uso diario.', category: 'smartphones', price: 429, rating: 4.3, stock: 17, brand: 'Aurora', thumbnail: 'https://cdn.dummyjson.com/product-images/smartphones/iphone-5/thumbnail.webp', images: [], reviews: [] },
  { sku: 'DEMO-LAPTOP-001', title: 'StudioBook 14', description: 'Portátil ligero con pantalla de 14 pulgadas.', category: 'laptops', price: 1199, rating: 4.7, stock: 9, brand: 'Studio', thumbnail: 'https://cdn.dummyjson.com/product-images/laptops/apple-macbook-pro-14-inch-space-grey/thumbnail.webp', images: [], reviews: [] },
  { sku: 'DEMO-LAPTOP-002', title: 'StudioBook Air', description: 'Portátil para trabajo, estudio y movilidad.', category: 'laptops', price: 899, rating: 4.4, stock: 12, brand: 'Studio', thumbnail: 'https://cdn.dummyjson.com/product-images/laptops/asus-zenbook-pro-duo-15/thumbnail.webp', images: [], reviews: [] },
  { sku: 'DEMO-TABLET-001', title: 'Canvas Tab 11', description: 'Tableta de 11 pulgadas con pantalla de alta resolución.', category: 'tablets', price: 549, rating: 4.5, stock: 14, brand: 'Canvas', thumbnail: 'https://cdn.dummyjson.com/product-images/tablets/ipad-mini-2021/thumbnail.webp', images: [], reviews: [] },
  { sku: 'DEMO-TABLET-002', title: 'Canvas Tab Go', description: 'Tableta ligera para lectura y entretenimiento.', category: 'tablets', price: 319, rating: 4.2, stock: 18, brand: 'Canvas', thumbnail: 'https://cdn.dummyjson.com/product-images/tablets/samsung-galaxy-tab-s8-plus/thumbnail.webp', images: [], reviews: [] },
  { sku: 'DEMO-ACC-001', title: 'Audio Buds Pro', description: 'Auriculares inalámbricos con cancelación de ruido.', category: 'mobile-accessories', price: 149, rating: 4.4, stock: 31, brand: 'Audio', thumbnail: 'https://cdn.dummyjson.com/product-images/mobile-accessories/amazon-echo-dot/thumbnail.webp', images: [], reviews: [] },
  { sku: 'DEMO-ACC-002', title: 'Power Pack 20K', description: 'Batería externa USB-C de 20 000 mAh.', category: 'mobile-accessories', price: 59, rating: 4.1, stock: 42, brand: 'Power', thumbnail: 'https://cdn.dummyjson.com/product-images/mobile-accessories/iphone-12-pro-max-silicone-case/thumbnail.webp', images: [], reviews: [] },
];

for (const product of products) {
  catalog.products.updateOne(
    { sku: product.sku },
    { $setOnInsert: { ...product, createdAt: new Date(), updatedAt: new Date() } },
    { upsert: true },
  );
}
print(`${products.length} productos de demostración verificados.`);
