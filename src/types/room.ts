import { z } from "zod";

// ---------------------------------------------------------------------------
// Room Playground — shared domain types & validation schemas.
// Single source of truth for BOTH the browser SPA and api/analyze.ts.
// All internal geometry is integer millimeters (mm), +x right, +y down.
// Local orientation at rotationDeg = 0: +y (bottom edge) is the semantic
// FRONT of a furniture item, -y (top edge) is the semantic BACK.
// DO NOT EDIT without messaging lead — the backend contract depends on it.
// ---------------------------------------------------------------------------

export const FurnitureCategorySchema = z.enum([
  "bed",
  "wardrobe",
  "desk",
  "sofa",
  "table",
  "chair",
  "mirror",
  "storage",
  "nightstand",
  "rug",
  "other",
]);
export type FurnitureCategory = z.infer<typeof FurnitureCategorySchema>;

export const DisplayUnitsSchema = z.enum(["cm", "m", "ft_in"]);
export type DisplayUnits = z.infer<typeof DisplayUnitsSchema>;

export const RetailerSchema = z.enum(["ikea", "jysk", "argos", "wayfair"]);
export type Retailer = z.infer<typeof RetailerSchema>;

export const DimensionMmSchema = z.number().int().min(100).max(5000);

export const CatalogItemSchema = z.object({
  id: z.string().regex(/^[a-z]+:[A-Za-z0-9._-]+$/), // "<retailer>:<sku>"
  retailer: RetailerSchema,
  sku: z.string().min(1),
  name: z.string().min(1).max(120),
  category: FurnitureCategorySchema,
  layer: z.enum(["floor", "obstacle"]),
  widthMm: DimensionMmSchema, // along local X axis
  depthMm: DimensionMmSchema, // along local Y axis
  heightMm: z.number().int().min(100).max(5000).nullable(),
  defaultFrontClearanceMm: z.number().int().min(0).max(2000),
  sourceUrl: z.string().url(),
  lastVerifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type CatalogItem = z.infer<typeof CatalogItemSchema>;

export const PointSchema = z.object({ x: z.number(), y: z.number() });
export type Point = z.infer<typeof PointSchema>;

export const RoomWallSchema = z
  .object({
    wallId: z.string().min(1),
    startMm: PointSchema,
    endMm: PointSchema,
  })
  .superRefine((wall, ctx) => {
    const dx = wall.endMm.x - wall.startMm.x;
    const dy = wall.endMm.y - wall.startMm.y;
    const len = Math.round(Math.hypot(dx, dy));
    if (len < 300 || len > 25000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Wall length ${len}mm out of bounds (300..25000)`,
      });
    }
  });
export type RoomWall = z.infer<typeof RoomWallSchema>;

export const ArchitecturalElementSchema = z
  .object({
    id: z.string().min(1),
    type: z.enum(["door", "window", "radiator", "pillar"]),
    // Wall-attached elements (door, window, radiator)
    wallId: z.string().min(1).optional(),
    offsetMm: z.number().min(0).optional(),
    widthMm: z.number().int().min(100).max(25000),
    depthMm: z.number().int().min(0).max(1000).optional(), // radiator protrusion / pillar depth
    // Door-specific
    doorType: z.enum(["hinged", "sliding", "opening"]).optional(),
    isPrimaryEntry: z.boolean().optional(),
    swingDirection: z.enum(["inward", "outward"]).optional(),
    hingeSide: z.enum(["left", "right"]).optional(),
    // Freestanding interior obstacle (pillar)
    xMm: z.number().optional(),
    yMm: z.number().optional(),
    rotationDeg: z.number().min(0).max(359).optional(),
  })
  .superRefine((el, ctx) => {
    if (el.type === "pillar") {
      if (el.xMm === undefined || el.yMm === undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Pillar requires xMm/yMm" });
      }
    } else if (!el.wallId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${el.type} requires wallId` });
    }
    if (el.type === "door" && el.doorType === "hinged") {
      if (!el.swingDirection || !el.hingeSide) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Hinged door requires swingDirection and hingeSide",
        });
      }
    }
  });
export type ArchitecturalElement = z.infer<typeof ArchitecturalElementSchema>;

export const PlacedFurnitureSchema = z.object({
  instanceId: z.string().min(1),
  catalogId: z.string().nullable(), // null for custom furniture
  label: z.string().min(1).max(60),
  category: FurnitureCategorySchema,
  layer: z.enum(["floor", "obstacle"]),
  xMm: z.number().min(-100_000).max(100_000), // center X, bounded like walls
  yMm: z.number().min(-100_000).max(100_000), // center Y, bounded like walls
  widthMm: DimensionMmSchema,
  depthMm: DimensionMmSchema,
  heightMm: DimensionMmSchema.optional(),
  rotationDeg: z.number().min(0).max(359),
  frontClearanceMm: z.number().int().min(0).max(2000),
});
export type PlacedFurniture = z.infer<typeof PlacedFurnitureSchema>;

export const ROOM_TYPES = ["bedroom", "living_room", "home_office", "studio", "dining", "other"] as const;

export const RoomContextSchema = z.object({
  occupants: z.number().int().min(1).max(10),
  roomType: z.enum(ROOM_TYPES),
  style: z.string().max(80),
  notes: z.string().max(500),
});
export type RoomContext = z.infer<typeof RoomContextSchema>;

const HexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

// Option lists shared by the schema and the design UI so chips can never
// drift from what validation accepts.
export const WALL_PATTERNS = ["plain", "stripe", "dot", "panel"] as const;
export const FLOOR_PATTERNS = ["plain", "wood", "tile", "concrete"] as const;
export const WINDOW_GLASS = ["clear", "tinted", "frosted"] as const;
export const FLOOR_SLOPE_AXES = ["x", "y"] as const;

// accentWallId: null means "no accent wall"; absent parses to null too.
export const DesignSchema = z.object({
  wallColor: HexColorSchema.default("#f5f1e8"),
  wallPattern: z.enum(WALL_PATTERNS).default("plain"),
  accentWallId: z.string().min(1).nullable().default(null),
  floorColor: HexColorSchema.default("#d9cbb8"),
  floorPattern: z.enum(FLOOR_PATTERNS).default("plain"),
  windowFrame: HexColorSchema.default("#3d3a33"),
  windowGlass: z.enum(WINDOW_GLASS).default("clear"),
  windowMullions: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(1),
  doorColor: HexColorSchema.default("#f5f1e8"),
  // Explicit accent-wall colour (no derived tones — the user picks it).
  accentColor: HexColorSchema.default("#9fb3c8"),
  skirtingMm: z.number().int().min(0).max(50).default(15),
  // Slanted house: floor tilts `floorSlopeDeg` down along `floorSlopeAxis`.
  floorSlopeDeg: z.number().min(0).max(15).default(0),
  floorSlopeAxis: z.enum(FLOOR_SLOPE_AXES).default("x"),
});
export type Design = z.infer<typeof DesignSchema>;
// Canonical defaults for a plan whose `design` key is entirely absent.
export const DESIGN_DEFAULTS: Design = DesignSchema.parse({});

// Muted, desaturated tones consistent with the schema defaults above.
export const DESIGN_PRESETS = {
  wallColors: [
    "#f5f1e8", "#ece5d8", "#ded5c4", "#c9bda9",
    "#b8c4b1", "#a3b5aa", "#9fb3c8", "#8d9db6",
    "#c8a9a2", "#b98f85", "#d8c8b0", "#e5d9c3",
  ] as const,
  floorColors: [
    "#d9cbb8", "#c4b49a", "#a98f6f", "#8a6f4d",
    "#b0aaa0", "#9a958c", "#c8bfae", "#7d6a52",
  ] as const,
  windowFrameColors: ["#3d3a33", "#f5f1e8", "#8a6f4d", "#5b8db8"] as const,
  doorColors: ["#f5f1e8", "#e8e0d0", "#c8b08f", "#8a6f4d"] as const,
  accentColors: [
    "#9fb3c8", "#8d9db6", "#a3b5aa", "#b8c4b1",
    "#b98f85", "#c8a9a2", "#c9bda9", "#7d6a52",
  ] as const,
} as const;

export const RoomPlanSchema = z
  .object({
    schemaVersion: z.literal(1),
    unitsDisplay: DisplayUnitsSchema,
    walls: z.array(RoomWallSchema).min(3).max(32),
    architecturalElements: z.array(ArchitecturalElementSchema).max(32),
    furniture: z.array(PlacedFurnitureSchema).max(40),
    context: RoomContextSchema,
    // Optional (not .default()-materialized) so old plans round-trip unchanged
    // through persistence; treat undefined design as DESIGN_DEFAULTS.
    design: DesignSchema.optional(),
  })
  .superRefine((plan, ctx) => {
    const ids = new Set<string>();
    for (const w of plan.walls) {
      if (ids.has(w.wallId)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate wallId ${w.wallId}` });
      ids.add(w.wallId);
    }
    for (const el of plan.architecturalElements) {
      if (ids.has(el.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate element id ${el.id}` });
      ids.add(el.id);
    }
    for (const f of plan.furniture) {
      if (ids.has(f.instanceId)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate instanceId ${f.instanceId}` });
      ids.add(f.instanceId);
    }
  });
export type RoomPlan = z.infer<typeof RoomPlanSchema>;

// --- Scoring report ---------------------------------------------------------

export const FengShuiFindingSchema = z.object({
  ruleId: z.string().min(1),
  source: z.enum(["deterministic", "ai"]),
  severity: z.enum(["critical", "warning", "positive"]),
  title: z.string().max(200),
  explanation: z.string().max(1000),
  affectedItemIds: z.array(z.string()).max(40),
});
export type FengShuiFinding = z.infer<typeof FengShuiFindingSchema>;

export const FengShuiRecommendationSchema = z.object({
  priority: z.number().int().min(1),
  action: z.string().max(500),
  targetItemIds: z.array(z.string()).max(40),
});
export type FengShuiRecommendation = z.infer<typeof FengShuiRecommendationSchema>;

export const FengShuiReportSchema = z.object({
  engineVersion: z.string(),
  degraded: z.boolean(),
  totalScore: z.number().int().min(1).max(100),
  breakdown: z.object({
    ergonomics: z.number().min(0).max(35),
    formSchool: z.number().min(0).max(35),
    visualBalanceAi: z.number().min(0).max(10),
    zoningAi: z.number().min(0).max(10),
    styleAlignmentAi: z.number().min(0).max(10),
  }),
  findings: z.array(FengShuiFindingSchema).max(100),
  recommendations: z.array(FengShuiRecommendationSchema).max(20),
});
export type FengShuiReport = z.infer<typeof FengShuiReportSchema>;

// --- POST /api/analyze contract ---------------------------------------------

export const DeterministicResultSchema = z.object({
  engineVersion: z.string(),
  ergonomics: z.number().min(0).max(35),
  formSchool: z.number().min(0).max(35),
  findings: z.array(FengShuiFindingSchema).max(100),
});
export type DeterministicResult = z.infer<typeof DeterministicResultSchema>;

export const AnalyzeRequestSchema = z.object({
  plan: RoomPlanSchema,
  deterministic: DeterministicResultSchema,
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

// Hard caps shared with api/analyze.ts
export const MAX_REQUEST_BODY_BYTES = 100 * 1024; // 100 KB
export const MAX_DECOMPRESSED_HASH_BYTES = 100 * 1024; // 100 KB
export const URL_HASH_WARN_CHARS = 4000;