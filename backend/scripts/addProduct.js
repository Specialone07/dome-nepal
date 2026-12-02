/**
 * Adds a product to the store from a JSON spec: uploads its photos to Cloudinary and creates the product.
 *
 *   cd backend
 *   node scripts/addProduct.js scripts/products/winter-trouser.json          (create)
 *   node scripts/addProduct.js scripts/products/winter-trouser.json --dry    (show what would happen)
 *   node scripts/addProduct.js scripts/products/winter-trouser.json --replace
 *
 * Spec fields: name, description, shortDescription, price, comparePrice, category, gender, tags,
 * photosDir (relative to the repo root), sizes, stock, colours [{ name, folder, hex, code }], sizeChart.
 * Photos: <photosDir>/<colour folder>/*.jpg, in file-name order; the first colour's first photo is the cover.
 * Needs backend/.env (MONGO_URI + CLOUDINARY_*).
 */
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const args = process.argv.slice(2);
const specPath = args.find(a => !a.startsWith('--'));
const DRY = args.includes('--dry');
const REPLACE = args.includes('--replace');
if (!specPath) { console.error('Usage: node scripts/addProduct.js <spec.json> [--dry] [--replace]'); process.exit(1); }

const spec = JSON.parse(fs.readFileSync(path.resolve(specPath), 'utf8'));
for (const k of ['name', 'description', 'price', 'category', 'photosDir', 'sizes', 'colours']) {
  if (spec[k] === undefined || spec[k] === '') { console.error(`Spec is missing "${k}"`); process.exit(1); }
}
const ROOT = path.join(__dirname, '../..');
const slugPart = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const filesFor = (folder) => {
  const dir = path.join(ROOT, spec.photosDir, folder);
  if (!fs.existsSync(dir)) throw new Error(`Missing photo folder: ${dir}`);
  const files = fs.readdirSync(dir).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort().map(f => path.join(dir, f));
  if (!files.length) throw new Error(`No photos in ${dir}`);
  return files;
};

(async () => {
  const plan = spec.colours.map(c => ({ ...c, files: filesFor(c.folder) }));
  const stock = Number(spec.stock ?? 10);
  console.log(`${spec.name}: ${plan.map(c => `${c.name} (${c.files.length} photos)`).join(', ')}; sizes ${spec.sizes.join(', ')}; Rs. ${spec.price}; ${stock} per size`);
  if (DRY) { console.log('Dry run: nothing changed.'); return; }

  const { cloudinary } = require('../config/cloudinary');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing in backend/.env');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000, family: 4 });
  const Product = require('../models/Product');

  const existing = await Product.findOne({ name: spec.name, isActive: true });
  if (existing && !REPLACE) throw new Error(`"${spec.name}" already exists. Use --replace to remove it and add it again.`);
  if (existing) { await Product.deleteOne({ _id: existing._id }); console.log(`Removed the existing ${spec.name}.`); }

  const folder = `dome-nepal/${spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const images = [];
  for (const c of plan) {
    for (const file of c.files) {
      const res = await cloudinary.uploader.upload(file, { folder, resource_type: 'image' });
      images.push({ url: res.secure_url, publicId: res.public_id, alt: `${spec.name} in ${c.name}`, color: c.name });
      console.log(`  uploaded ${c.folder}/${path.basename(file)}`);
    }
  }
  const variants = plan.flatMap(c => spec.sizes.map(size => ({
    size, color: c.name, colorHex: c.hex || '#000000', stock, sku: [slugPart(spec.name), c.code || slugPart(c.name), size].join('-'),
  })));
  const product = await Product.create({
    name: spec.name, description: spec.description, shortDescription: spec.shortDescription || '',
    price: Number(spec.price), comparePrice: Number(spec.comparePrice || 0),
    category: spec.category, gender: spec.gender || 'unisex', tags: spec.tags || [],
    images, variants, sizeChart: spec.sizeChart || { enabled: false },
    isFeatured: spec.isFeatured ?? true, newArrival: spec.newArrival ?? true, isActive: true,
  });
  console.log(`\nDone. "${product.name}" is live: /products/${product.slug}  (${variants.length} variants, ${images.length} photos)`);
})()
  .catch(err => { console.error('\nFailed:', err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
