import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { CampusAdModel } from '../models/CampusAd.js';
import { CampusConfigModel } from '../models/CampusConfig.js';
import { FollowEdgeModel } from '../models/FollowEdge.js';
import { GroupOrderModel } from '../models/GroupOrder.js';
import { ProductModel } from '../models/Product.js';
import { RestaurantModel } from '../models/Restaurant.js';
import { TenantModel } from '../models/Tenant.js';
import { UserModel } from '../models/User.js';

export async function seedPilotDatabase({ defaultPassword } = {}) {
  const rawPassword =
    defaultPassword ||
    process.env.SEED_DEFAULT_PASSWORD ||
    crypto.randomBytes(12).toString('base64url');
  const passwordHash = await bcrypt.hash(rawPassword, env.bcryptRounds);

  const tenants = [
    { id: 'north-campus', name: 'North Campus College', shortName: 'North Campus', active: true },
    { id: 'south-eng', name: 'South Engineering Institute', shortName: 'South Eng', active: true },
  ];
  for (const t of tenants) {
    await TenantModel.updateOne({ id: t.id }, { $setOnInsert: t }, { upsert: true });
  }

  const configs = [
    { tenantId: 'north-campus', extraChargePaise: 0, orderSeq: 1046 },
    { tenantId: 'south-eng', extraChargePaise: 500, orderSeq: 1046 },
  ];
  for (const c of configs) {
    await CampusConfigModel.updateOne(
      { tenantId: c.tenantId },
      { $setOnInsert: c },
      { upsert: true }
    );
  }

  const users = [
    {
      id: 'u-aarav',
      publicId: '@aarav_24',
      name: 'Aarav Sharma',
      initials: 'AS',
      email: 'aarav.24@campus.edu',
      passwordHash,
      role: 'customer',
      tenantId: 'north-campus',
      status: 'active',
      emailVerified: true,
    },
    {
      id: 'u-ananya',
      publicId: '@ananya_k',
      name: 'Ananya Kulkarni',
      initials: 'AK',
      email: 'ananya.k@campus.edu',
      passwordHash,
      role: 'customer',
      tenantId: 'north-campus',
      status: 'active',
      emailVerified: true,
    },
    {
      id: 'u-rohan',
      publicId: '@rohan_m',
      name: 'Rohan Mehta',
      initials: 'RM',
      email: 'rohan.m@campus.edu',
      passwordHash,
      role: 'customer',
      tenantId: 'north-campus',
      status: 'active',
      emailVerified: true,
    },
    {
      id: 'u-priya',
      publicId: '@priya_s',
      name: 'Priya Nair',
      initials: 'PN',
      email: 'priya.s@campus.edu',
      passwordHash,
      role: 'customer',
      tenantId: 'north-campus',
      status: 'active',
      emailVerified: true,
    },
    {
      id: 'u-meera-south',
      publicId: '@meera_se',
      name: 'Meera Joshi',
      initials: 'MJ',
      email: 'meera@southeng.edu',
      passwordHash,
      role: 'customer',
      tenantId: 'south-eng',
      status: 'active',
      emailVerified: true,
    },
    {
      id: 'u-manager-chai',
      publicId: '@chai_mgr',
      name: 'Vikram Patel',
      initials: 'VP',
      email: 'manager@chaipoint.campus',
      passwordHash,
      role: 'manager',
      tenantId: 'north-campus',
      status: 'active',
      emailVerified: true,
      restaurantId: 'rest-chai',
    },
    {
      id: 'u-worker-dev',
      publicId: '@rider_dev',
      name: 'Devender Singh',
      initials: 'DS',
      email: 'devender@rituals.ops',
      passwordHash,
      role: 'worker',
      tenantId: 'north-campus',
      status: 'active',
      emailVerified: true,
    },
    {
      id: 'u-admin',
      publicId: '@rituals_admin',
      name: 'Campus Operations',
      initials: 'CO',
      email: 'ops@rituals.campus',
      passwordHash,
      role: 'admin',
      tenantId: 'north-campus',
      status: 'active',
      emailVerified: true,
    },
  ];
  for (const u of users) {
    await UserModel.updateOne({ id: u.id }, { $setOnInsert: u }, { upsert: true });
  }

  const follows = [
    { id: 'f-1', tenantId: 'north-campus', followerId: 'u-aarav', followingId: 'u-ananya', createdAtMs: Date.now() },
    { id: 'f-2', tenantId: 'north-campus', followerId: 'u-aarav', followingId: 'u-rohan', createdAtMs: Date.now() },
    { id: 'f-3', tenantId: 'north-campus', followerId: 'u-ananya', followingId: 'u-aarav', createdAtMs: Date.now() },
  ];
  for (const f of follows) {
    await FollowEdgeModel.updateOne({ id: f.id }, { $setOnInsert: f }, { upsert: true });
  }

  const restaurants = [
    {
      id: 'rest-chai',
      tenantId: 'north-campus',
      name: 'Chai Point Canteen',
      cuisineSummary: 'Chai, samosas, bun maska',
      etaLabel: '15–20m',
      deliveryFeePaise: 4000,
      imageUrl: '/assets/chai-point.jpg',
      categories: ['snacks'],
      active: true,
    },
    {
      id: 'rest-nizam',
      tenantId: 'north-campus',
      name: 'Nizam Campus Kitchen',
      cuisineSummary: 'Biryani, kebabs, raita',
      etaLabel: '25–30m',
      deliveryFeePaise: 5000,
      imageUrl: '/assets/nizam.jpg',
      categories: ['meals'],
      active: true,
    },
    {
      id: 'rest-south-brew',
      tenantId: 'south-eng',
      name: 'South Quad Espresso',
      cuisineSummary: 'Cold brew, bagels, wraps',
      etaLabel: '10–15m',
      deliveryFeePaise: 3500,
      imageUrl: '/assets/south-brew.jpg',
      categories: ['snacks'],
      active: true,
    },
  ];
  for (const r of restaurants) {
    await RestaurantModel.updateOne({ id: r.id }, { $setOnInsert: r }, { upsert: true });
  }

  const products = [
    {
      id: 'chai-combo',
      restaurantId: 'rest-chai',
      tenantId: 'north-campus',
      name: 'Kulhad Masala Chai + 2 Samosas',
      description: 'Freshly brewed ginger-cardamom chai with crisp aloo samosas.',
      pricePaise: 6500,
      active: true,
    },
    {
      id: 'bun-maska',
      restaurantId: 'rest-chai',
      tenantId: 'north-campus',
      name: 'Butter Bun Maska',
      description: 'Warm toasted sweet bun layered with salted white butter.',
      pricePaise: 3500,
      active: true,
    },
    {
      id: 'chicken-biryani',
      restaurantId: 'rest-nizam',
      tenantId: 'north-campus',
      name: 'Chicken Dum Biryani',
      description: 'Saffron basmati rice layered with marinated chicken and mirchi ka salan.',
      pricePaise: 18000,
      active: true,
    },
    {
      id: 'south-bagel',
      restaurantId: 'rest-south-brew',
      tenantId: 'south-eng',
      name: 'Smoked Cheese Bagel + Cold Brew',
      description: 'Toasted sesame bagel with cream cheese and 18h cold brew.',
      pricePaise: 12000,
      active: true,
    },
  ];
  for (const p of products) {
    await ProductModel.updateOne({ id: p.id }, { $setOnInsert: p }, { upsert: true });
  }

  const ads = [
    {
      id: 'ad-1',
      tenantId: 'north-campus',
      kicker: 'Offline cash • Single drop point',
      headline: 'Split delivery fees',
      body: 'Invite followers to share the delivery fee equally in integer paise before the timer closes.',
      ctaLabel: 'Start group',
      active: true,
    },
    {
      id: 'ad-2',
      tenantId: 'south-eng',
      kicker: 'Offline cash • Single drop point',
      headline: 'Split delivery fees',
      body: 'Pool snacks and coffee orders with South Eng classmates you follow before the deadline.',
      ctaLabel: 'Start group',
      active: true,
    },
  ];
  for (const a of ads) {
    await CampusAdModel.updateOne({ id: a.id }, { $setOnInsert: a }, { upsert: true });
  }

  const nowMs = Date.now();
  await GroupOrderModel.updateOne(
    { id: 'grp-chai-evening' },
    {
      $setOnInsert: {
        id: 'grp-chai-evening',
        tenantId: 'north-campus',
        hostUserId: 'u-ananya',
        restaurantId: 'rest-chai',
        title: 'Evening Chai Run — North Gate Hostel',
        meetingPoint: 'North Gate Hostel',
        deadlineUtcMs: nowMs + 15 * 60 * 1000,
        status: 'open',
        participants: [
          {
            userId: 'u-ananya',
            joinedAtMs: nowMs,
            items: [{ productId: 'chai-combo', name: 'Kulhad Masala Chai + 2 Samosas', unitPricePaise: 6500, qty: 1 }],
          },
        ],
      },
    },
    { upsert: true }
  );

  return { seeded: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    await connectDatabase();
    const generated = process.env.SEED_DEFAULT_PASSWORD ? null : crypto.randomBytes(12).toString('base64url');
    await seedPilotDatabase({ defaultPassword: generated ?? process.env.SEED_DEFAULT_PASSWORD });
    console.log('Seed completed successfully.');
    if (generated) {
      console.log(`Generated local dev seed password (not persisted in repo): ${generated}`);
    }
    await disconnectDatabase();
  })();
}
