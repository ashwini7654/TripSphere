import { PrismaClient, UserRole, CancellationPolicyType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function addDays(base: Date, days: number): Date {
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days));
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
    {
      name: 'Maison Lumière Paris',
      slug: 'maison-lumiere-paris',
      description: 'Haussmann-era luxury boutique hotel near the Louvre with rooftop Eiffel Tower terrace.',
      city: 'Paris',
      country: 'France',
      address: '42 Rue Saint-Honoré, Paris',
      latitude: 48.8606,
      longitude: 2.3376,
      starRating: 4.9,
      amenities: ['wifi', 'breakfast', 'concierge', 'spa', 'restaurant'],
      cancellationPolicy: CancellationPolicyType.FLEXIBLE,
      rooms: [
        { name: 'Parisian Classic King', description: 'Juliet balcony overlooking historic courtyard', maxGuests: 2, basePriceCents: 29500, totalUnits: 7, amenities: ['wifi', 'ac', 'espresso'] },
        { name: 'Eiffel Panorama Suite', description: 'Top-floor suite with private terrace view', maxGuests: 3, basePriceCents: 54000, totalUnits: 2, amenities: ['wifi', 'ac', 'terrace', 'minibar'] },
      ],
    },
    {
      name: 'Ubud Canopy Sanctuary',
      slug: 'ubud-canopy-sanctuary-bali',
      description: 'Rainforest cliffside villas above the Ayung River with private infinity plunge pools.',
      city: 'Bali',
      country: 'Indonesia',
      address: 'Jalan Raya Sayan, Ubud, Bali',
      latitude: -8.5069,
      longitude: 115.2425,
      starRating: 4.8,
      amenities: ['wifi', 'pool', 'spa', 'breakfast', 'yoga'],
      cancellationPolicy: CancellationPolicyType.MODERATE,
      rooms: [
        { name: 'Jungle Pool Villa', description: 'Private infinity pool & outdoor rain shower', maxGuests: 2, basePriceCents: 21000, totalUnits: 6, amenities: ['wifi', 'plunge-pool', 'ac'] },
        { name: 'Two-Bedroom River Estate', description: 'Expansive teak pavilion for families', maxGuests: 4, basePriceCents: 42000, totalUnits: 3, amenities: ['wifi', 'pool', 'kitchenette'] },
      ],
    },
    {
      name: 'Crescent Palm Palace',
      slug: 'crescent-palm-palace-dubai',
      description: 'Iconic waterfront resort on Palm Jumeirah with private beach, cabanas, and skyline views.',
      city: 'Dubai',
      country: 'UAE',
      address: 'West Crescent, Palm Jumeirah, Dubai',
      latitude: 25.1124,
      longitude: 55.139,
      starRating: 4.9,
      amenities: ['wifi', 'pool', 'beachfront', 'spa', 'gym', 'breakfast'],
      cancellationPolicy: CancellationPolicyType.STRICT,
      rooms: [
        { name: 'Arabian Sea Deluxe', description: 'Floor-to-ceiling windows with marina view', maxGuests: 2, basePriceCents: 31000, totalUnits: 9, amenities: ['wifi', 'ac', 'balcony'] },
        { name: 'Royal Sky Suite', description: 'Panoramic suite with private lounge access', maxGuests: 4, basePriceCents: 65000, totalUnits: 2, amenities: ['wifi', 'ac', 'butler', 'jacuzzi'] },
      ],
    },
    {
      name: 'Caldera Cliff Suites',
      slug: 'caldera-cliff-suites-santorini',
      description: 'Whitewashed Aegean cave suites perched above Oia with sunset infinity terraces.',
      city: 'Santorini',
      country: 'Greece',
      address: 'Nikolaou Nomikou, Oia, Santorini',
      latitude: 36.4618,
      longitude: 25.3753,
      starRating: 4.8,
      amenities: ['wifi', 'pool', 'breakfast', 'beachfront'],
      cancellationPolicy: CancellationPolicyType.MODERATE,
      rooms: [
        { name: 'Aegean Cave Queen', description: 'Traditional vaulted suite with sea-view terrace', maxGuests: 2, basePriceCents: 26000, totalUnits: 5, amenities: ['wifi', 'ac', 'terrace'] },
        { name: 'Sunset Infinity Suite', description: 'Private heated plunge pool facing the caldera', maxGuests: 3, basePriceCents: 46000, totalUnits: 2, amenities: ['wifi', 'plunge-pool', 'breakfast'] },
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

      const inventoryRows = Array.from({ length: 120 }, (_, i) => ({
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

  console.log('Seed completed with 7 hotels. Sample traveler:', traveler.email, 'manager:', manager.email);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
