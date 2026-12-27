import { PrismaClient, UserRole, CancellationPolicyType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function addDays(base: Date, days: number): Date {
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days));
  return d;
}

async function main() {
  const passwordHash = await bcrypt.hash('TripSphere!2026', 10);

  const traveler = await prisma.user.upsert({
    where: { email: 'traveler@tripsphere.local' },
    update: {},
    create: {
      email: 'traveler@tripsphere.local',
      passwordHash,
      fullName: 'Aarav Mehta',
      phone: '+1-555-0101',
      role: UserRole.TRAVELER,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@tripsphere.local' },
    update: {},
    create: {
      email: 'manager@tripsphere.local',
      passwordHash,
      fullName: 'Elena Vance',
      phone: '+1-555-0102',
      role: UserRole.PROPERTY_MANAGER,
    },
  });

  await prisma.user.upsert({
    where: { email: 'support@tripsphere.local' },
    update: {},
    create: {
      email: 'support@tripsphere.local',
      passwordHash,
      fullName: 'Marcus Chen',
      phone: '+1-555-0103',
      role: UserRole.SUPPORT_AGENT,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@tripsphere.local' },
    update: {},
    create: {
      email: 'admin@tripsphere.local',
      passwordHash,
      fullName: 'Priya Nair',
      phone: '+1-555-0104',
      role: UserRole.ADMIN,
    },
  });

  const propertiesData = [
    {
      name: 'Azure Horizon Resort & Spa',
      slug: 'azure-horizon-resort-goa',
      description: 'Oceanfront boutique resort with infinity pool, private beach access, and Ayurvedic spa.',
      city: 'Goa',
      country: 'India',
      address: '14 Calangute Beach Road, North Goa',
      latitude: 15.5494,
      longitude: 73.7535,
      starRating: 4.8,
      amenities: ['wifi', 'pool', 'spa', 'breakfast', 'beachfront', 'parking'],
      cancellationPolicy: CancellationPolicyType.MODERATE,
      rooms: [
        { name: 'Deluxe Ocean View', description: 'King bed, private balcony facing the Arabian Sea', maxGuests: 2, basePriceCents: 18500, totalUnits: 8, amenities: ['wifi', 'ac', 'balcony', 'minibar'] },
        { name: 'Beachfront Villa Suite', description: 'Spacious suite with plunge pool and butler service', maxGuests: 4, basePriceCents: 34000, totalUnits: 3, amenities: ['wifi', 'ac', 'plunge-pool', 'kitchenette'] },
      ],
    },
    {
      name: 'Sakura Grand Kyoto',
      slug: 'sakura-grand-kyoto',
      description: 'Modern ryokan-inspired hotel steps from Gion district with rooftop onsen.',
      city: 'Kyoto',
      country: 'Japan',
      address: '88 Higashiyama-ku, Kyoto',
      latitude: 35.0037,
      longitude: 135.7785,
      starRating: 4.9,
      amenities: ['wifi', 'onsen', 'breakfast', 'concierge', 'gym'],
      cancellationPolicy: CancellationPolicyType.FLEXIBLE,
      rooms: [
        { name: 'Zen Tatami Queen', description: 'Minimalist tatami room with soaking tub', maxGuests: 2, basePriceCents: 22000, totalUnits: 10, amenities: ['wifi', 'ac', 'soaking-tub'] },
        { name: 'Imperial Garden Suite', description: 'Corner suite overlooking private bamboo courtyard', maxGuests: 3, basePriceCents: 39000, totalUnits: 4, amenities: ['wifi', 'ac', 'garden-view', 'espresso'] },
      ],
    },
    {
      name: 'Alpine Crest Lodge',
      slug: 'alpine-crest-lodge-zermatt',
      description: 'Ski-in/ski-out timber chalet with Matterhorn views and fireside dining.',
      city: 'Zermatt',
      country: 'Switzerland',
      address: '22 Bahnhofstrasse, Zermatt',
      latitude: 46.0207,
      longitude: 7.7491,
      starRating: 4.7,
      amenities: ['wifi', 'ski-access', 'sauna', 'restaurant', 'fireplace'],
      cancellationPolicy: CancellationPolicyType.STRICT,
      rooms: [
        { name: 'Matterhorn Standard', description: 'Cozy alpine room with heated floors', maxGuests: 2, basePriceCents: 27500, totalUnits: 6, amenities: ['wifi', 'heating', 'mountain-view'] },
        { name: 'Summit Loft', description: 'Two-level chalet loft for families or groups', maxGuests: 5, basePriceCents: 49500, totalUnits: 2, amenities: ['wifi', 'fireplace', 'kitchen', 'balcony'] },
      ],
    },
  ];

  const today = new Date();
  for (const prop of propertiesData) {
    const property = await prisma.property.upsert({
      where: { slug: prop.slug },
      update: {},
      create: {
        managerId: manager.id,
        name: prop.name,
        slug: prop.slug,
        description: prop.description,
        city: prop.city,
        country: prop.country,
        address: prop.address,
        latitude: prop.latitude,
        longitude: prop.longitude,
        starRating: prop.starRating,
        amenities: prop.amenities,
        cancellationPolicy: prop.cancellationPolicy,
      },
    });

    for (const roomData of prop.rooms) {
      const existingRoom = await prisma.roomType.findFirst({
        where: { propertyId: property.id, name: roomData.name },
      });

      const roomType =
        existingRoom ??
        (await prisma.roomType.create({
          data: {
            propertyId: property.id,
            name: roomData.name,
            description: roomData.description,
            maxGuests: roomData.maxGuests,
            basePriceCents: roomData.basePriceCents,
            totalUnits: roomData.totalUnits,
            amenities: roomData.amenities,
          },
        }));

      // Seasonal rate plan for days 15..45
      const existingPlan = await prisma.ratePlan.findFirst({
        where: { roomTypeId: roomType.id, name: 'Peak Season Rate' },
      });
      if (!existingPlan) {
        await prisma.ratePlan.create({
          data: {
            roomTypeId: roomType.id,
            name: 'Peak Season Rate',
            startDate: addDays(today, 15),
            endDate: addDays(today, 45),
            priceMultiplier: 1.25,
            minNights: 2,
            discountPercent: 0,
            isRefundable: true,
          },
        });
      }

      // Seed 90 days of inventory
      const inventoryRows = Array.from({ length: 90 }, (_, i) => ({
        roomTypeId: roomType.id,
        date: addDays(today, i),
        totalUnits: roomType.totalUnits,
        heldUnits: 0,
        bookedUnits: 0,
      }));

      await prisma.roomInventory.createMany({
        data: inventoryRows,
        skipDuplicates: true,
      });
    }
  }

  console.log('Seed completed. Sample traveler:', traveler.email, 'manager:', manager.email);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
