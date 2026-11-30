/**
 * Creates the "Zipup Hoodie" collection: uploads the studio photos to Cloudinary and adds the
 * product (Black / Navy / Bottle Green x XL / XXL) to the store database.
 *
 *   cd backend
 *   node scripts/addZipupHoodie.js --price 3499            (price is required)
 *   node scripts/addZipupHoodie.js --price 3499 --compare 4500 --stock 10
 *   node scripts/addZipupHoodie.js --price 3499 --dry      (show what would happen, change nothing)
 *   node scripts/addZipupHoodie.js --price 3499 --replace  (delete an existing "Zipup Hoodie" first)
 *   node scripts/addZipupHoodie.js --update-chart          (only refresh the size chart of the existing product)
 *
 * Needs backend/.env (MONGO_URI + CLOUDINARY_*), the same file the server uses.
 * Photos are read from <repo>/product-photos/zipup-hoodie/<colour>/*.jpg
 */
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf(`--${name}`); return i > -1 ? args[i + 1] : fallback; };
const flag = (name) => args.includes(`--${name}`);

const UPDATE_CHART = flag('update-chart');
const price = Number(arg('price'));
if (!UPDATE_CHART && (!price || price <= 0)) {
  console.error('Please give the selling price:  node scripts/addZipupHoodie.js --price 3499 [--compare 4500] [--stock 10] [--dry] [--replace]');
  process.exit(1);
}
const comparePrice = Number(arg('compare', 0)) || 0;
const stock = Math.max(0, Number(arg('stock', 10)));
const DRY = flag('dry');
const SKIP_UPLOAD = flag('skip-upload'); // for local testing only: uses placeholder URLs

const PHOTOS = path.join(__dirname, '../../product-photos/zipup-hoodie');
// Gallery order = the order the colours are listed on the product (first photo is the cover).
const COLOURS = [
  { folder: 'black', name: 'Black', code: 'BLK', hex: '#1a1a1a' },
  { folder: 'navy', name: 'Navy', code: 'NVY', hex: '#1b2a4a' },
  { folder: 'bottle-green', name: 'Bottle Green', code: 'BGR', hex: '#0b4d32' },
];
const SIZES = ['XL', 'XXL'];

// Size 1 = XL, Size 2 = XXL (measurements in inches)
const SIZE_CHART = {
  enabled: true,
  unit: 'in',
  preset: 'hoodie',
  measurements: [
    { key: 'chest', label: 'Chest' },
    { key: 'body_length', label: 'Body Length' },
    { key: 'sleeve_length', label: 'Sleeve Length' },
  ],
  rows: [
    { size: 'XL', values: { chest: '43', body_length: '26', sleeve_length: '24.5' } },
    { size: 'XXL', values: { chest: '45', body_length: '27', sleeve_length: '25.5' } },
  ],
  note: 'XL: recommended below 5\'7" and up to 75 kg\nXXL: recommended 5\'7" to 6\'0" and up to 90+ kg',
};

const filesFor = (folder) => {
  const dir = path.join(PHOTOS, folder);
  if (!fs.existsSync(dir)) throw new Error(`Missing photo folder: ${dir}`);
  return fs.readdirSync(dir).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort().map(f => path.join(dir, f));
};

(async () => {
  if (UPDATE_CHART) {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing in backend/.env');
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000, family: 4 });
    const Product = require('../models/Product');
    const p = await Product.findOne({ name: 'Zipup Hoodie', isActive: true });
    if (!p) throw new Error('No active "Zipup Hoodie" found. Create it first with --price.');
    p.sizeChart = SIZE_CHART;
    await p.save();
    console.log('Size chart updated on "Zipup Hoodie":', SIZE_CHART.rows.map(r => `${r.size} (${Object.values(r.values).join(' / ')})`).join('  '));
    return;
  }
  const plan = COLOURS.map(c => ({ ...c, files: filesFor(c.folder) }));
  const total = plan.reduce((n, c) => n + c.files.length, 0);
  console.log(`Zipup Hoodie: ${plan.map(c => `${c.name} (${c.files.length} photos)`).join(', ')}; sizes ${SIZES.join(', ')}; price Rs. ${price}${comparePrice ? ` (was ${comparePrice})` : ''}; ${stock} per size`);
  if (DRY) { console.log(`Dry run: would upload ${total} photos and create the product. Nothing changed.`); return; }

  let cloudinary;
  if (!SKIP_UPLOAD) {
    ({ cloudinary } = require('../config/cloudinary'));
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      throw new Error('Cloudinary keys are missing in backend/.env');
    }
  }
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing in backend/.env');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000, family: 4 });
  const Product = require('../models/Product');

  const existing = await Product.findOne({ name: 'Zipup Hoodie' });
  if (existing && !flag('replace')) throw new Error('"Zipup Hoodie" already exists. Use --replace to remove it and add it again.');
  if (existing) { await Product.deleteOne({ _id: existing._id }); console.log('Removed the existing Zipup Hoodie.'); }

  const images = [];
  for (const c of plan) {
    for (const file of c.files) {
      if (SKIP_UPLOAD) {
        images.push({ url: `https://example.com/${c.folder}/${path.basename(file)}`, publicId: '', alt: `Zipup Hoodie in ${c.name}`, color: c.name });
        continue;
      }
      const res = await cloudinary.uploader.upload(file, { folder: 'dome-nepal/zipup-hoodie', resource_type: 'image' });
      images.push({ url: res.secure_url, publicId: res.public_id, alt: `Zipup Hoodie in ${c.name}`, color: c.name });
      console.log(`  uploaded ${c.folder}/${path.basename(file)}`);
    }
  }

  const variants = plan.flatMap(c => SIZES.map(size => ({ size, color: c.name, colorHex: c.hex, stock, sku: `ZIPUP-${c.code}-${size}` })));
  const product = await Product.create({
    name: 'Zipup Hoodie',
    description: 'A full-zip hoodie with a roomy hood and front pockets. Designed in Kathmandu and proudly Nepali-made. Available in Black, Navy and Bottle Green, in sizes XL and XXL.',
    shortDescription: 'Full-zip hoodie in Black, Navy and Bottle Green. Sizes XL and XXL.',
    price,
    comparePrice,
    category: 'outerwear',
    gender: 'unisex',
    tags: ['zipup hoodie', 'zip hoodie', 'hoodie', 'zipup'],
    images,
    variants,
    isFeatured: true,
    newArrival: true,
    isActive: true,
    sizeChart: SIZE_CHART,
  });
  console.log(`\nDone. "${product.name}" is live: /products/${product.slug}`);
  console.log(`${variants.length} variants, ${images.length} photos. Size chart included (XL / XXL).`);
})()
  .catch(err => { console.error('\nFailed:', err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
