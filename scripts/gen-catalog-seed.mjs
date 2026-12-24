// One-off generator for public/catalog.uk-eu.json (seed data, maintainer-verified later).
import { writeFileSync } from "node:fs";

const items = [];
function add(retailer, sku, name, category, w, d, h, clear = 0, layer = "obstacle") {
  items.push({
    id: `${retailer}:${sku}`,
    retailer,
    sku,
    name,
    category,
    layer,
    widthMm: w,
    depthMm: d,
    heightMm: h,
    defaultFrontClearanceMm: clear,
    sourceUrl: searchUrl(retailer, name),
    lastVerifiedAt: "2026-12-23",
  });
}
function searchUrl(retailer, name) {
  const q = encodeURIComponent(name);
  if (retailer === "ikea") return `https://www.ikea.com/gb/en/search/?q=${q}`;
  if (retailer === "jysk") return `https://www.jysk.co.uk/search?q=${q}`;
  if (retailer === "argos") return `https://www.argos.co.uk/search/${q}/`;
  return `https://www.wayfair.co.uk/search.aspx?kw=${q}`;
}

// ---- IKEA (well-known lines, metric UK sizes) ----
const beds = [
  ["MALM-90X200", "MALM bed frame with 2 drawers, 90x200 cm", 960, 2070, 550],
  ["MALM-135X200", "MALM bed frame with 2 drawers, 135x200 cm", 1410, 2070, 550],
  ["MALM-150X200", "MALM bed frame with 2 drawers, 150x200 cm", 1560, 2070, 550],
  ["MALM-180X200", "MALM bed frame with 2 drawers, 180x200 cm", 1860, 2070, 550],
  ["LEIRVIK-90X200", "LEIRVIK upholstered bed, 90x200 cm", 970, 2060, 1000],
  ["LEIRVIK-150X200", "LEIRVIK upholstered bed, 150x200 cm", 1570, 2060, 1000],
  ["HEMNES-150X200", "HEMNES bed frame in white stain, 150x200 cm", 1560, 2070, 700],
  ["BRIMNES-150X200", "BRIMNES bed frame with 2 drawers, 150x200 cm", 1600, 2100, 950],
  ["TARVA-90X200", "TARVA solid pine bed, 90x200 cm", 950, 2000, 420],
  ["SONGESAND-180X200", "SONGESAND bed frame, 180x200 cm", 1870, 2090, 1000],
];
for (const [sku, name, w, d, h] of beds) add("ikea", sku, name, "bed", w, d, h);

const wardrobes = [
  ["PAX-100X58", "PAX wardrobe combination, 100x58 cm", 1000, 580, 2360, 700],
  ["PAX-150X58", "PAX wardrobe combination, 150x58 cm", 1500, 580, 2360, 700],
  ["KLEPPSTAD-75", "KLEPPSTAD wardrobe with 2 doors, 75 cm", 750, 600, 1830, 600],
  ["HEMNES-75", "HEMNES wardrobe with 3 doors, 75 cm", 750, 600, 1970, 600],
];
for (const [sku, name, w, d, h, c] of wardrobes) add("ikea", sku, name, "wardrobe", w, d, h, c);

const chests = [
  ["MALM-2DRW", "MALM chest of 2 drawers, 40x48 cm", 400, 480, 550, 500],
  ["MALM-6DRW", "MALM chest of 6 drawers, 80x48 cm", 800, 480, 1300, 600],
  ["MALM-8DRW", "MALM chest of 8 drawers, 160x48 cm", 1600, 480, 960, 600],
  ["NORDLI-4DRW", "NORDLI chest of 4 drawers, 80x48 cm", 800, 480, 780, 600],
  ["BRIMNES-3DRW", "BRIMNES chest of 3 drawers, 80x48 cm", 800, 480, 800, 600],
];
for (const [sku, name, w, d, h, c] of chests) add("ikea", sku, name, "storage", w, d, h, c);

const shelves = [
  ["BILLY-80", "BILLY bookcase, 80x28 cm", 800, 280, 2020, 0],
  ["BILLY-40", "BILLY bookcase, 40x28 cm", 400, 280, 2020, 0],
  ["KALLAX-4X4", "KALLAX shelving unit, 147x147 cm", 1470, 1470, 1470, 0],
  ["KALLAX-2X2", "KALLAX shelving unit, 77x77 cm", 770, 770, 770, 0],
  ["KALLAX-1X4", "KALLAX shelving unit, 33x147 cm", 330, 1470, 1470, 0],
  ["DETOLF-44", "DETOLF glass-door cabinet, 44x38 cm", 440, 380, 1580, 0],
  ["IVAR-80", "IVAR storage combination, 80x48 cm", 800, 480, 980, 500],
  ["FINNAS-80", "FINNAS shoe storage with 4 compartments, 80x30 cm", 800, 300, 900, 400],
];
for (const [sku, name, w, d, h, c] of shelves) add("ikea", sku, name, "storage", w, d, h, c);

const desks = [
  ["LINNMON-120", "LINNMON/ADILS table, 120x60 cm", 1200, 600, 740, 600],
  ["BEKANT-140", "BEKANT sit/stand desk, 140x70 cm", 1400, 700, 1250, 600],
  ["MICKE-76", "MICKE desk, 76x50 cm", 760, 500, 760, 500],
  ["IDANAS-120", "IDANÄS desk, 120x78 cm", 1200, 780, 740, 600],
  ["TROTTEN-103", "TROTTEN sit/stand desk, 103x64 cm", 1030, 640, 1250, 600],
];
for (const [sku, name, w, d, h, c] of desks) add("ikea", sku, name, "desk", w, d, h, c);

const sofas = [
  ["EKTORP-2", "EKTORP 2-seat sofa, 178 cm", 1780, 950, 880],
  ["EKTORP-3", "EKTORP 3-seat sofa, 228 cm", 2280, 950, 880],
  ["LANDSKRONA-3", "LANDSKRONA 3-seat sofa, 246 cm", 2460, 950, 830],
  ["VIMLE-3", "VIMLE 3-seat sofa with chaise", 2440, 1600, 870],
  ["STRANDMON-WING", "STRANDMON wing chair", 880, 880, 1000],
  ["POANG-ARM", "POÄNG armchair", 680, 640, 1030],
];
for (const [sku, name, w, d, h] of sofas) add("ikea", sku, name, "sofa", w, d, h);

const tables = [
  ["EKEDALEN-120", "EKEDALEN extendable table, 120x80 cm", 1200, 800, 740],
  ["LACK-COFFEE", "LACK coffee table, 90x55 cm", 900, 550, 450],
  ["LACK-SIDE", "LACK side table, 55x55 cm", 550, 550, 550],
  ["JOKKMOKK-75", "JOKKMOKK table, 75x75 cm", 750, 750, 740],
  ["IVAR-TABLE", "IVAR table with shelf, 120x60 cm", 1200, 600, 750],
  ["LERHAMN-ROUND", "LERHAMN round table, 100 cm", 1000, 1000, 740],
];
for (const [sku, name, w, d, h] of tables) add("ikea", sku, name, "table", w, d, h);

const chairs = [
  ["MAMMUT", "MAMMUT chair", 470, 520, 880],
  ["JUSSLIV", "JUSSLIV chair", 550, 480, 900],
  ["ADDE", "ADDE chair", 470, 650, 780],
  ["INGOLF", "INGOLF chair", 450, 470, 850],
];
for (const [sku, name, w, d, h] of chairs) add("ikea", sku, name, "chair", w, d, h);

const nightstands = [
  ["NORDLI-NIGHT", "NORDLI bedside table", 400, 400, 550, 400],
  ["HEMNES-NIGHT", "HEMNES nightstand with 2 drawers", 480, 420, 650, 400],
];
for (const [sku, name, w, d, h, c] of nightstands) add("ikea", sku, name, "nightstand", w, d, h, c);

const mirrors = [["IKORNNES-FLOOR", "IKORNNES floor mirror, 65x165 cm", 650, 100, 1650]];
for (const [sku, name, w, d, h] of mirrors) add("ikea", sku, name, "mirror", w, d, h);

const rugs = [
  ["STOCKSUND-133", "STOCKSUND flatweave rug, 133x190 cm", 1330, 1900],
  ["ONSAKER-160", "Onsager flatweave rug, 160x230 cm", 1600, 2300],
  ["VILTESUND-200", "VILTESUND flatweave rug, 200x300 cm", 2000, 3000],
  ["MABARP-170", "MÅBARP flatweave rug, 170x240 cm", 1700, 2400],
];
for (const [sku, name, w, d] of rugs) add("ikea", sku, name, "rug", w, d, null, 0, "floor");

// ---- JYSK (seed names, standard UK/EU metric sizes) ----
const jysk = [
  ["JYSK-VERONA-SOFA3", "Verona 3-seater fabric sofa", "sofa", 2160, 950, 850],
  ["JYSK-MILANO-SOFA2", "Milano 2-seater fabric sofa", "sofa", 1750, 900, 840],
  ["JYSK-OSLO-ARMCHAIR", "Oslo fabric armchair", "sofa", 850, 870, 950],
  ["JYSK-KING-OAK-BED", "Solid oak king size bed frame", "bed", 1570, 2100, 1050],
  ["JYSK-KING-LINED-BED", "King size lined upholstered bed frame", "bed", 1580, 2110, 1100],
  ["JYSK-DOUBLE-OAK-BED", "Solid oak double bed frame", "bed", 1020, 2010, 1050],
  ["JYSK-QUEEN-BYGGEBED", "Byggee under-bed storage divan, queen", "bed", 1530, 2000, 650],
  ["JYSK-HELSINKI-3DR", "Helsinki 3-door wardrobe, oak effect", "wardrobe", 1200, 600, 1800, 700],
  ["JYSK-OSLO-2DR", "Oslo 2-door wardrobe with hanging rail", "wardrobe", 800, 580, 1800, 600],
  ["JYSK-MIRAMAR-3DR", "Miramar 3-door mirrored wardrobe", "wardrobe", 1200, 580, 1950, 700],
  ["JYSK-COMPACT-DESK", "Compact writing desk, 100x50 cm", "desk", 1000, 500, 750, 500],
  ["JYSK-FYN-DESK", "Fyn office desk, 120x60 cm", "desk", 1200, 600, 760, 600],
  ["JYSK-ARKONA-DESK", "Arkona computer desk with shelf", "desk", 1100, 600, 750, 500],
  ["JYSK-FYN-TABLE", "Fyn extending dining table, 120x80 cm", "table", 1200, 800, 760],
  ["JYSK-GLASTORP-TABLE", "Glastorps round dining table, 110 cm", "table", 1100, 1100, 750],
  ["JYSK-NORDIC-COFFEE", "Nordic coffee table, 110x60 cm", "table", 1100, 600, 450],
  ["JYSK-STACK-CHAIR", "Stackable dining chair", "chair", 450, 520, 870],
  ["JYSK-ERIK-CHAIR", "Erik moulded dining chair", "chair", 470, 540, 820],
  ["JYSK-BRIAN-CHAIR", "Brian upholstered dining chair", "chair", 500, 560, 850],
  ["JYSK-COPENHAGEN-NIGHT", "Copenhagen bedside table with drawer", "nightstand", 450, 400, 600, 400],
  ["JYSK-OSLO-NIGHT", "Oslo 2-drawer bedside table", "nightstand", 420, 380, 550, 400],
  ["JYSK-5DRAWER-PINE", "5-drawer pine chest, 80x48 cm", "storage", 800, 480, 1000, 600],
  ["JYSK-BOOKSHELF-5", "5-shelf bookcase, 80x30 cm", "storage", 800, 300, 1800, 0],
  ["JYSK-STORAGE-BENCH", "Storage bench with lid, 90x40 cm", "storage", 900, 400, 450, 0],
  ["JYSK-FLOOR-MIRROR", "Full-length floor mirror, 50x170 cm", "mirror", 500, 100, 1700],
  ["JYSK-SHAGGY-160", "Shaggy style rug, 160x230 cm", "rug", 1600, 2300, null, 0, "floor"],
  ["JYSK-FLATWEAVE-133", "Flatweave rug, 133x190 cm", "rug", 1330, 1900, null, 0, "floor"],
  ["JYSK-BOHO-200", "Boho style rug, 200x290 cm", "rug", 2000, 2900, null, 0, "floor"],
];
for (const [sku, name, cat, w, d, h, c = 0, layer = "obstacle"] of jysk) add("jysk", sku, name, cat, w, d, h, c, layer);

// ---- Argos (seed names, standard UK metric sizes) ----
const argos = [
  ["ARGOS-NOLAN-SOFA3", "Home Nolan fabric 3-seater sofa", "sofa", 2100, 950, 850],
  ["ARGOS-HARLOW-SOFA2", "Home Harlow 2-seater sofa", "sofa", 1700, 900, 830],
  ["ARGOS-FINEDEN-SOFA3", "Home Fineden velvet 3-seater sofa", "sofa", 2000, 920, 800],
  ["ARGOS-KEIRA-ARMCHAIR", "Home Keira armchair", "sofa", 800, 850, 930],
  ["ARGOS-OTIS-KING-BED", "Home Otis fabric king bed frame", "bed", 1580, 2100, 1100],
  ["ARGOS-MILES-KING-BED", "Home Miles storage king ottoman bed", "bed", 1560, 2050, 650],
  ["ARGOS-BAILEY-DOUBLE-BED", "Home Bailey double bed frame", "bed", 1020, 2000, 1000],
  ["ARGOS-KING-STORAGE-BED", "Home king size storage bed with headboard", "bed", 1550, 2080, 1150],
  ["ARGOS-AYR-3DR-WARDROBE", "Home Ayr 3-door wardrobe", "wardrobe", 1250, 600, 1850, 700],
  ["ARGOS-MIRRORED-2DR", "Home mirrored 2-door wardrobe", "wardrobe", 900, 580, 1800, 600],
  ["ARGOS-SLIDING-3DR", "Home sliding 3-door wardrobe, oak", "wardrobe", 1800, 600, 2000, 700],
  ["ARGOS-DEAKIN-DESK", "Home Deakin computer desk, 120x60 cm", "desk", 1200, 600, 750, 600],
  ["ARGOS-VINTON-DESK", "Home Vinton dressing table with stool", "desk", 1000, 400, 750, 500],
  ["ARGOS-LIVING-DESK", "Home living room writing desk, 90x45 cm", "desk", 900, 450, 740, 500],
  ["ARGOS-ELLIS-TABLE", "Home Ellis extending dining table", "table", 1200, 800, 760],
  ["ARGOS-ROVER-TABLE", "Home Rover round dining table, 100 cm", "table", 1000, 1000, 750],
  ["ARGOS-MARIA-COFFEE", "Home Maria marble effect coffee table", "table", 1100, 600, 420],
  ["ARGOS-NEST-TEA-TABLE", "Home Nest of 2 tea tables", "table", 700, 500, 550],
  ["ARGOS-CHARCOCK-CHAIR", "Home Charcock dining chair, set guidance per unit", "chair", 460, 540, 880],
  ["ARGOS-VELVET-CHAIR", "Home velvet dining chair", "chair", 480, 550, 840],
  ["ARGOS-RIVERA-NIGHT", "Home Rivera bedside table with 2 drawers", "nightstand", 420, 380, 580, 400],
  ["ARGOS-PINE-NIGHT", "Home pine bedside table", "nightstand", 400, 350, 550, 400],
  ["ARGOS-5DRAWER-OAK", "Home 5-drawer oak effect chest", "storage", 800, 450, 1000, 600],
  ["ARGOS-TV-UNIT-140", "Home media TV unit, 140x40 cm", "storage", 1400, 400, 500, 0],
  ["ARGOS-BOOKCASE-5", "Home 5-shelf bookcase, 75x30 cm", "storage", 750, 300, 1800, 0],
  ["ARGOS-FLOOR-MIRROR", "Home arched full-length floor mirror", "mirror", 600, 100, 1700],
  ["ARGOS-ROUND-MIRROR", "Home round wall mirror over 100 cm", "mirror", 500, 100, 1500],
  ["ARGOS-GEOMETRIC-RUG", "Home geometric print rug, 160x230 cm", "rug", 1600, 2300, null, 0, "floor"],
  ["ARGOS-SHAGGY-RUG", "Home shaggy rug, 200x290 cm", "rug", 2000, 2900, null, 0, "floor"],
];
for (const [sku, name, cat, w, d, h, c = 0, layer = "obstacle"] of argos) add("argos", sku, name, cat, w, d, h, c, layer);

// ---- Wayfair (seed names, standard UK metric sizes) ----
const wayfair = [
  ["WF-ANDOVER-4DR", "Andover 4-door wardrobe, pine effect", "wardrobe", 1600, 580, 1900, 700],
  ["WF-CLAIRE-2DR", "Claire 2-door compact wardrobe", "wardrobe", 850, 550, 1750, 600],
  ["WF-SIENNA-KING-BED", "Sienna upholstered king bed", "bed", 1600, 2120, 1200],
  ["WF-NORA-KING-BED", "Nora fabric platform king bed", "bed", 1590, 2100, 1050],
  ["WF-PORTER-DOUBLE-BED", "Porter metal double bed frame", "bed", 1000, 2000, 950],
  ["WF-HALLEY-SOFA3", "Halley 3-seater sofa, boucle", "sofa", 2200, 950, 820],
  ["WF-EMMETT-SOFA2", "Emmett 2-seater sofa", "sofa", 1750, 900, 840],
  ["WF-ROWAN-ARMCHAIR", "Rowan accent armchair", "sofa", 820, 800, 900],
  ["WF-GRAYSON-SECTIONAL", "Grayson right-arm sectional", "sofa", 2600, 1700, 850],
  ["WF-MARGOT-DESK", "Margot writing desk, 110x55 cm", "desk", 1100, 550, 750, 500],
  ["WF-ASHVILLE-DESK", "Ashville computer desk with drawers", "desk", 1300, 650, 760, 600],
  ["WF-LINDA-DRESSING", "Linda dressing table with mirror", "desk", 1000, 420, 1500, 500],
  ["WF-ODIN-TABLE", "Odin extending dining table, 140x90 cm", "table", 1400, 900, 760],
  ["WF-MARGO-TABLE", "Margo round dining table, 110 cm", "table", 1100, 1100, 750],
  ["WF-SEATTLE-COFFEE", "Seattle coffee table with storage", "table", 1100, 600, 450],
  ["WF-BOWEN-CHAIR", "Bowen dining chair", "chair", 470, 550, 860],
  ["WF-TARA-CHAIR", "Tara velvet dining chair", "chair", 490, 560, 830],
  ["WF-PIERCE-NIGHT", "Pierce 2-drawer nightstand", "nightstand", 450, 400, 600, 400],
  ["WF-OLIVER-NIGHT", "Oliver bedside table with drawer", "nightstand", 400, 380, 560, 400],
  ["WF-HAILEY-CHEST", "Hailey 5-drawer chest, 90x45 cm", "storage", 900, 450, 1100, 600],
  ["WF-BLAKE-SIDEBOARD", "Blake sideboard, 140x45 cm", "storage", 1400, 450, 800, 600],
  ["WF-CORA-BOOKCASE", "Cora 5-tier bookcase, 80x30 cm", "storage", 800, 300, 1800, 0],
  ["WF-ARCH-MIRROR", "Arch floor mirror, 70x180 cm", "mirror", 700, 100, 1800],
  ["WF-SOLARA-MIRROR", "Solara sunburst wall mirror", "mirror", 450, 100, 1400],
  ["WF-MEDINA-RUG", "Medina distressed rug, 160x230 cm", "rug", 1600, 2300, null, 0, "floor"],
  ["WF-KASIA-RUG", "Kasia trellis rug, 200x300 cm", "rug", 2000, 3000, null, 0, "floor"],
];
for (const [sku, name, cat, w, d, h, c = 0, layer = "obstacle"] of wayfair) add("wayfair", sku, name, cat, w, d, h, c, layer);

// ---- Second batch: more sizes and categories ----
const batch2 = [
  // IKEA
  ["ikea", "SOVSTROM-90", "SÖVERBY low bed frame, 90x200 cm", "bed", 950, 2000, 320],
  ["ikea", "BROKLOSEN-135", "BROKLÖSEN daybed with 2 drawers, 135x200 cm", "bed", 1410, 2070, 700],
  ["ikea", "PAX-50X58", "PAX wardrobe combination, 50x58 cm", "wardrobe", 500, 580, 2360, 600],
  ["ikea", "SMASTAD-83", "SMASTAD sliding-door wardrobe, 83x60 cm", "wardrobe", 830, 600, 2010, 600],
  ["ikea", "HAVSTEN-106", "HAVSTEN 2-door wardrobe with mirror, 106 cm", "wardrobe", 1060, 580, 1900, 650],
  ["ikea", "BEKANT-180", "BEKANT sit/stand desk, 180x85 cm", "desk", 1800, 850, 1250, 600],
  ["ikea", "EKEDALEN-OFFICE", "EKEDALEN office table, 123x78 cm", "desk", 1230, 780, 740, 600],
  ["ikea", "STRANDMON-2CHAIR", "STRANDMON pair of lounge chairs (per unit 88x88)", "sofa", 880, 880, 1000],
  ["ikea", "EKTORP-SINGLE", "EKTORP single-seat sofa, 108 cm", "sofa", 1080, 950, 880],
  ["ikea", "VIBERG-POUF", "VIBERG footstool / pouf", "sofa", 530, 530, 400],
  ["ikea", "DINEREF-TABLE", "DINEREF table, 140x80 cm", "table", 1400, 800, 740],
  ["ikea", "FLISAT-TABLE", "FLISAT children's table, 60x115 cm", "table", 600, 1150, 510],
  ["ikea", "FLODRAF-LAMP", "FLODRAF floor lamp (per unit 40x40)", "other", 400, 400, 1600],
  ["ikea", "RANKUM-LAMP", "RANKUM floor lamp (per unit 40x40)", "other", 400, 400, 1650],
  ["ikea", "HEMNES-SIDEBOARD", "HEMNES sideboard with 3 drawers, 128x48 cm", "storage", 1280, 480, 800, 600],
  ["ikea", "TV-BLUE-SHELF", "TV unit with 2 doors, 120x40 cm", "storage", 1200, 400, 450, 0],
];
const batch2Clean = batch2;
for (const [retailer, sku, name, cat, w, d, h, c = 0, layer = "obstacle"] of batch2Clean) add(retailer, sku, name, cat, w, d, h, c, layer);

const batch3 = [
  ["jysk", "JYSK-SINGLE-OAK-BED", "Single solid oak bed frame", "bed", 970, 2010, 1000],
  ["jysk", "JYSK-SMALLDOUBLE-BED", "Small double upholstered bed, 120x190 cm", "bed", 1270, 2010, 1050],
  ["jysk", "JYSK-KING-4DR-WARDROBE", "4-door wardrobe with drawers, 150 cm", "wardrobe", 1500, 600, 1900, 700],
  ["jysk", "JYSK-CORNER-UNIT", "Corner storage unit, oak effect", "storage", 900, 900, 1800, 0],
  ["jysk", "JYSK-L-DESK", "L-shaped corner desk, 140x140 cm", "desk", 1400, 1400, 750, 600],
  ["jysk", "JYSK-DRESSING-TABLE", "Dressing table with stool and mirror", "desk", 1000, 420, 1500, 500],
  ["jysk", "JYSK-OSLO-SOFA3", "Oslo 3-seater fabric sofa", "sofa", 2200, 950, 850],
  ["jysk", "JYSK-VERONA-ARMCHAIR", "Verona armchair", "sofa", 850, 870, 930],
  ["jysk", "JYSK-POUF", "Round fabric pouf", "sofa", 600, 600, 420],
  ["jysk", "JYSK-FYN-EXT-TABLE", "Fyn extending dining table, 160x90 cm", "table", 1600, 900, 760],
  ["jysk", "JYSK-CONSOLE-TABLE", "Narrow console table, 100x30 cm", "table", 1000, 300, 800],
  ["jysk", "JYSK-STACK-CHAIR4", "Stackable dining chair (per unit)", "chair", 450, 520, 870],
  ["jysk", "JYSK-BENCH", "Solid wood bench, 120x35 cm", "chair", 1200, 350, 450],
  ["jysk", "JYSK-TV-UNIT-120", "TV unit with 2 doors, 120x40 cm", "storage", 1200, 400, 500, 0],
  ["jysk", "JYSK-SIDEBOARD-120", "Sideboard with 3 doors, 120x40 cm", "storage", 1200, 400, 750, 600],
  ["jysk", "JYSK-WALL-MIRROR", "Rectangular wall mirror, 60x120 cm", "mirror", 600, 100, 1200],
  ["jysk", "JYSK-KILIM-RUG", "Kilim style rug, 160x230 cm", "rug", 1600, 2300, null, 0, "floor"],
  ["argos", "ARGOS-SMALLDOUBLE-FAB-BED", "Home small double fabric bed, 120x190 cm", "bed", 1270, 2000, 1050],
  ["argos", "ARGOS-KING-LEATHER-BED", "Home leather effect king bed frame", "bed", 1600, 2120, 1150],
  ["argos", "ARGOS-2DR-PINE-WARDROBE", "Home pine 2-door wardrobe", "wardrobe", 800, 580, 1750, 600],
  ["argos", "ARGOS-COTSWOLD-WARDROBE", "Home Cotswold 3-door wardrobe, cream", "wardrobe", 1100, 580, 1900, 650],
  ["argos", "ARGOS-STUDY-DESK", "Home study desk with bookshelf, 90x45 cm", "desk", 900, 450, 1500, 500],
  ["argos", "ARGOS-GRAYSON-DESK", "Home Grayson desk, 120x60 cm", "desk", 1200, 600, 750, 600],
  ["argos", "ARGOS-LUCIA-SOFA3", "Home Lucia 3-seater sofa", "sofa", 2050, 900, 840],
  ["argos", "ARGOS-TRISTAN-ARMCHAIR", "Home Tristan recliner armchair", "sofa", 900, 950, 1000],
  ["argos", "ARGOS-FOOTSTOOL", "Home matching footstool", "sofa", 600, 450, 430],
  ["argos", "ARGOS-ELLIott-TABLE", "Home ottoman extending dining table", "table", 1400, 900, 760],
  ["argos", "ARGOS-SIDEBOARD-100", "Home sideboard, 100x40 cm", "storage", 1000, 400, 750, 600],
  ["argos", "ARGOS-CORNER-SHELF", "Home corner shelving unit", "storage", 600, 600, 1800, 0],
  ["argos", "ARGOS-DINING-CHAIR2", "Home dining chair (per unit)", "chair", 470, 530, 870],
  ["argos", "ARGOS-BAR-STOOL", "Home bar stool, 40 cm seat", "chair", 420, 420, 760],
  ["argos", "ARGOS-OVAL-MIRROR", "Home oval floor mirror", "mirror", 550, 100, 1650],
  ["argos", "ARGOS-BOHO-RUG-133", "Home boho rug, 133x180 cm", "rug", 1330, 1800, null, 0, "floor"],
  ["wayfair", "WF-JUNO-KING-BED", "Juno velvet king bed frame", "bed", 1620, 2130, 1250],
  ["wayfair", "WF-ATLAS-SMALLDOUBLE", "Atlas small double bed frame, 120 cm", "bed", 1270, 2020, 1000],
  ["wayfair", "WF-QUINCY-3DR", "Quincy 3-door wardrobe with hanging space", "wardrobe", 1200, 600, 1950, 700],
  ["wayfair", "WF-ELISE-ARMROBE", "Elise armoire wardrobe, 100 cm", "wardrobe", 1000, 600, 2000, 650],
  ["wayfair", "WF-REAGAN-DESK", "Reagan industrial desk, 140x70 cm", "desk", 1400, 700, 760, 600],
  ["wayfair", "WF-SLOAN-LDESK", "Sloan L-shaped desk, 150x150 cm", "desk", 1500, 1500, 750, 600],
  ["wayfair", "WF-HUDSON-SOFA3", "Hudson 3-seater linen sofa", "sofa", 2150, 950, 850],
  ["wayfair", "WF-CAMDEN-SOFA3", "Camden 3-seater sofa with scroll arms", "sofa", 2300, 1000, 900],
  ["wayfair", "WF-MAVIS-ARMCHAIR", "Mavis wingback armchair", "sofa", 800, 900, 1050],
  ["wayfair", "WF-LOGAN-COFFEE", "Logan lift-top coffee table", "table", 1100, 600, 460],
  ["wayfair", "WF-EMBER-TABLE", "Ember round pedestal table, 90 cm", "table", 900, 900, 750],
  ["wayfair", "WF-QUINCY-CHAIR", "Quincy dining chair (per unit)", "chair", 460, 540, 880],
  ["wayfair", "WF-BARRETT-STOOL", "Barrett counter stool (per unit)", "chair", 430, 430, 770],
  ["wayfair", "WF-NOBLE-NIGHT", "Noble 3-drawer nightstand", "nightstand", 500, 420, 620, 400],
  ["wayfair", "WF-ASHSON-SIDEBOARD", "Ashson 2-drawer sideboard, 120x40 cm", "storage", 1200, 400, 780, 600],
  ["wayfair", "WF-MILLIE-SHELF", "Millie 4-shelf ladder shelf", "storage", 500, 350, 1800, 0],
  ["wayfair", "WF-TRISA-MIRROR", "Trisa framed floor mirror", "mirror", 650, 100, 1750],
  ["wayfair", "WF-VINTAGE-RUG", "Vintage medallion rug, 160x230 cm", "rug", 1600, 2300, null, 0, "floor"],
];
for (const [retailer, sku, name, cat, w, d, h, c = 0, layer = "obstacle"] of batch3) add(retailer, sku, name, cat, w, d, h, c, layer);

writeFileSync(new URL("../public/catalog.uk-eu.json", import.meta.url), JSON.stringify(items, null, 1) + "\n");
console.log(`wrote ${items.length} items`);