/**
 * Cost Estimation Engine
 * Estimates project costs based on Maharashtra schedule of rates (2024-25).
 * All prices in INR (₹).
 */

const RATES = {
  // RCC Underground Tank (per m³ of volume)
  rccTank: {
    material: 4500,   // ₹/m³ — cement, steel, aggregate, sand
    labour: 1800,     // ₹/m³ — mason + helpers
    shuttering: 800,  // ₹/m³ — formwork
    waterproofing: 400, // ₹/m³ — bituminous coating
    excavation: 350,  // ₹/m³ — manual excavation
  },

  // Filter system
  filter: {
    gravel: 1200,     // ₹/m³ — 20-40mm graded gravel
    sand: 800,        // ₹/m³ — fine sand 0.6-2mm
    container: 2500,  // per filter unit — MS/concrete filter chamber
    plumbing: 1500,   // per filter — inlet/outlet pipes + fittings
  },

  // Pipes and fittings
  pipe: {
    // ₹/running metre
    pvc75: 120,
    pvc100: 180,
    pvc110: 210,
    pvc150: 320,
    pvc200: 520,
    pvc250: 780,
    // Fittings
    elbow: 80,       // per piece
    tee: 120,        // per piece
    coupling: 40,     // per piece
    bracket: 60,      // per piece (pipe support)
  },

  // Gutter
  gutter: {
    pvc: 250,        // ₹/running metre — 100x75mm PVC gutter
    gi: 380,         // ₹/running metre — GI gutter
    brackets: 45,    // per piece — gutter bracket/hanger
  },

  // First-flush diverter
  firstFlush: {
    barrel: 3500,    // per unit — 200L plastic drum + fittings
    plumbing: 800,   // piping + ball valve
  },

  // Recharge structures
  recharge: {
    pitExcavation: 350,  // ₹/m³ — manual excavation
    gravel: 1200,        // ₹/m³ — gravel fill
    pipe: 180,           // ₹/rm — perforated PVC pipe
    mesh: 45,            // ₹/m² — GI mesh cover
    chamber: 8000,       // per unit — inspection chamber
  },

  // Miscellaneous
  misc: {
    landscaping: 150,    // ₹/m² — backfilling + compaction
    painting: 45,        // ₹/m² — exterior painting
    signage: 500,        // per unit — RWH system sign board
  },

  // Contingency
  contingencyPct: 0.10, // 10% of subtotal
  gstPct: 0.05,         // 5% GST on materials
};

function getPipeRate(dia) {
  if (dia <= 75) return RATES.pipe.pvc75;
  if (dia <= 100) return RATES.pipe.pvc100;
  if (dia <= 110) return RATES.pipe.pvc110;
  if (dia <= 150) return RATES.pipe.pvc150;
  if (dia <= 200) return RATES.pipe.pvc200;
  return RATES.pipe.pvc250;
}

export function estimateCost(data) {
  const {
    tankSize, _dp, totalArea, _roofBlocks,
    _firstFlushVol, pipeDia, filterArea, _filterDia,
    _rScore, rRec, _gwDepth, _soilType,
  } = data;

  const items = [];

  // ── 1. RCC Underground Tank ──────────────────────────────────────────────
  const tankVol = tankSize; // m³
  const tankExcavVol = tankSize * 1.3; // 30% extra for working space
  const tankCost = {
    excavation: Math.round(tankExcavVol * RATES.rccTank.excavation),
    material: Math.round(tankVol * RATES.rccTank.material),
    labour: Math.round(tankVol * RATES.rccTank.labour),
    shuttering: Math.round(tankVol * RATES.rccTank.shuttering),
    waterproofing: Math.round(tankVol * RATES.rccTank.waterproofing),
  };
  const tankTotal = Object.values(tankCost).reduce((s, v) => s + v, 0);
  items.push({
    category: "RCC Underground Tank",
    icon: "🛢️",
    items: [
      { name: `Excavation (${tankExcavVol.toFixed(1)} m³)`, cost: tankCost.excavation },
      { name: `Concrete + Steel (${tankVol} m³)`, cost: tankCost.material },
      { name: `Labour (mason + helpers)`, cost: tankCost.labour },
      { name: `Shuttering / Formwork`, cost: tankCost.shuttering },
      { name: `Waterproofing (bituminous)`, cost: tankCost.waterproofing },
    ],
    subtotal: tankTotal,
  });

  // ── 2. Filtration System ─────────────────────────────────────────────────
  const gravelVol = filterArea * 0.3; // 300mm layer
  const sandVol = filterArea * 0.3;
  const filterCost = {
    gravel: Math.round(gravelVol * RATES.filter.gravel),
    sand: Math.round(sandVol * RATES.filter.sand),
    container: RATES.filter.container,
    plumbing: RATES.filter.plumbing,
  };
  const filterTotal = Object.values(filterCost).reduce((s, v) => s + v, 0);
  items.push({
    category: "Dual-Media Filter",
    icon: "🔬",
    items: [
      { name: `Gravel (${gravelVol.toFixed(2)} m³)`, cost: filterCost.gravel },
      { name: `Sand (${sandVol.toFixed(2)} m³)`, cost: filterCost.sand },
      { name: `Filter Chamber (MS/Concrete)`, cost: filterCost.container },
      { name: `Plumbing (inlet/outlet)`, cost: filterCost.plumbing },
    ],
    subtotal: filterTotal,
  });

  // ── 3. Conveyance System (Gutters + Downpipes) ──────────────────────────
  const gutterLen = Math.sqrt(totalArea) * 1.5; // approx perimeter
  const downpipeLen = 3; // avg 3m per downpipe, assume 1 for simplicity
  const pipeRate = getPipeRate(pipeDia);
  const conveyCost = {
    gutter: Math.round(gutterLen * RATES.gutter.pvc),
    gutterBrackets: Math.round((gutterLen / 1.5) * RATES.gutter.brackets),
    downpipe: Math.round(downpipeLen * pipeRate),
    fittings: RATES.pipe.elbow * 2 + RATES.pipe.tee * 1 + RATES.pipe.coupling * 2,
    brackets: RATES.pipe.bracket * 4,
  };
  const conveyTotal = Object.values(conveyCost).reduce((s, v) => s + v, 0);
  items.push({
    category: "Conveyance System",
    icon: "🔧",
    items: [
      { name: `PVC Gutter (${gutterLen.toFixed(1)} m)`, cost: conveyCost.gutter },
      { name: `Gutter Brackets (${Math.round(gutterLen/1.5)} pcs)`, cost: conveyCost.gutterBrackets },
      { name: `${pipeDia}mm Downpipe (${downpipeLen}m)`, cost: conveyCost.downpipe },
      { name: `Fittings (elbows, tees, couplings)`, cost: conveyCost.fittings },
      { name: `Pipe Brackets (4 pcs)`, cost: conveyCost.brackets },
    ],
    subtotal: conveyTotal,
  });

  // ── 4. First-Flush Diverter ─────────────────────────────────────────────
  const ffCost = {
    barrel: RATES.firstFlush.barrel,
    plumbing: RATES.firstFlush.plumbing,
  };
  const ffTotal = Object.values(ffCost).reduce((s, v) => s + v, 0);
  items.push({
    category: "First-Flush Diverter",
    icon: "🔄",
    items: [
      { name: `200L Drum + Fittings`, cost: ffCost.barrel },
      { name: `Plumbing (ball valve + piping)`, cost: ffCost.plumbing },
    ],
    subtotal: ffTotal,
  });

  // ── 5. Recharge Structure (conditional) ──────────────────────────────────
  let rechargeTotal = 0;
  if (rRec.type !== "Storage Tank" && rRec.type !== "Storage Tank Only") {
    const pitVol = rRec.type.includes("Pit") ? 1.5 * 1.5 * 2 : 0.5 * 0.5 * 4; // shaft vs pit
    const gravelFill = pitVol * 0.6;
    const rechargeItems = [
      { name: `Excavation (${pitVol.toFixed(1)} m³)`, cost: Math.round(pitVol * RATES.recharge.pitExcavation) },
      { name: `Gravel Fill (${gravelFill.toFixed(1)} m³)`, cost: Math.round(gravelFill * RATES.recharge.gravel) },
      { name: `Perforated PVC Pipe (3m)`, cost: Math.round(3 * RATES.recharge.pipe) },
      { name: `GI Mesh Cover`, cost: Math.round(1.5 * 1.5 * RATES.recharge.mesh) },
    ];
    rechargeTotal = rechargeItems.reduce((s, i) => s + i.cost, 0);
    items.push({
      category: `Recharge: ${rRec.type}`,
      icon: "🌱",
      items: rechargeItems,
      subtotal: rechargeTotal,
    });
  }

  // ── SUBTOTAL ─────────────────────────────────────────────────────────────
  const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
  const contingency = Math.round(subtotal * RATES.contingencyPct);
  const materialOnly = items.reduce((s, i) =>
    s + i.items.reduce((ss, item) => ss + item.cost, 0), 0);
  const gst = Math.round(materialOnly * RATES.gstPct);
  const grandTotal = subtotal + contingency + gst;

  return {
    items,
    summary: {
      subtotal,
      contingency,
      gst,
      grandTotal,
      perSqm: totalArea > 0 ? Math.round(grandTotal / totalArea) : 0,
      perM3: tankSize > 0 ? Math.round(grandTotal / tankSize) : 0,
    },
    rates: RATES,
  };
}

export function formatINR(amount) {
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}
