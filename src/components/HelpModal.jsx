import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

const TABS = [
  {
    id: "how",
    label: "How to Use",
    icon: "📋",
    content: [
      {
        step: 1,
        icon: "📍",
        title: "Tell us where you are",
        desc: "Tap \"Use My Location\" to auto-detect your rainfall and groundwater. Or enter details manually.",
      },
      {
        step: 2,
        icon: "🏠",
        title: "Measure your roof",
        desc: "Enter the length and width of each roof section. Even rough estimates work — just measure the outer edges.",
      },
      {
        step: 3,
        icon: "👥",
        title: "How many people?",
        desc: "Select your building type and enter how many people use water here daily.",
      },
      {
        step: 4,
        icon: "🌱",
        title: "Check your soil",
        desc: "Pick your soil type (or let us auto-detect it). This helps us recommend the best recharge system.",
      },
      {
        step: 5,
        icon: "📊",
        title: "See your results",
        desc: "View how much rainwater you can collect, the right tank size, and estimated cost — all in plain language.",
      },
    ],
  },
  {
    id: "what",
    label: "What is RWH?",
    icon: "💧",
    content: [
      {
        icon: "🌧️",
        title: "Rainwater Harvesting",
        desc: "Rainwater harvesting is the simple idea of catching rain that falls on your roof, storing it in a tank, and using it for daily needs like washing, gardening, or even drinking (after filtering).",
      },
      {
        icon: "🏗️",
        title: "Why do it?",
        desc: "It reduces your water bill, provides water during dry months, recharges groundwater, and is required by law in many Indian states.",
      },
      {
        icon: "💰",
        title: "Is it worth it?",
        desc: "Most systems pay for themselves in 2-4 years. A typical house in Maharashtra can collect 50,000-100,000 litres per year from its roof.",
      },
    ],
  },
  {
    id: "glossary",
    label: "Glossary",
    icon: "📖",
    content: [
      { icon: "💧", title: "Runoff Coefficient", desc: "How much rain your roof catches. A concrete roof catches 80% of rain (C=0.8), while a thatched roof catches only 30% (C=0.3)." },
      { icon: "🚿", title: "First Flush", desc: "The first bit of rain that washes dirt off your roof. We divert the first 10% to keep your stored water clean." },
      { icon: "📊", title: "Water Savings (WSE)", desc: "What percentage of your water need can be met by rainwater. Higher is better — 60%+ is excellent." },
      { icon: "🛢️", title: "Tank Size", desc: "How big your storage tank should be. Calculated based on your roof size, rainfall, and water demand." },
      { icon: "⛏️", title: "Recharge", desc: "Putting excess rainwater back into the ground to refill underground water. Good for the environment." },
      { icon: "🌊", title: "Water Table", desc: "How far below the surface groundwater sits. Shallow = easy recharge. Deep = need deeper structures." },
      { icon: "🏠", title: "LPCD", desc: "Litres Per Capita Per Day — how much water one person uses per day. Average Indian household: 135 LPCD." },
      { icon: "📐", title: "Catchment Area", desc: "The total roof area that collects rain. Bigger roof = more rainwater." },
    ],
  },
];

const overlay = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
  exit: { opacity: 0 },
};

const modal = {
  hidden: { opacity: 0, scale: 0.95, y: 20 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { type: "spring", damping: 25, stiffness: 300 } },
  exit: { opacity: 0, scale: 0.95, y: 20, transition: { duration: 0.2 } },
};

export default function HelpModal({ open, onClose }) {
  const [tab, setTab] = useState("how");
  const current = TABS.find(t => t.id === tab);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={overlay}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          style={{
            position: "fixed", inset: 0, zIndex: 9999,
            background: "rgba(15,23,42,0.6)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: "1rem",
          }}
        >
          <motion.div
            variants={modal}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={e => e.stopPropagation()}
            style={{
              background: "#fff", borderRadius: "16px", width: "100%", maxWidth: "520px",
              maxHeight: "85vh", display: "flex", flexDirection: "column",
              boxShadow: "0 25px 60px rgba(0,0,0,0.3)",
              overflow: "hidden",
            }}
          >
            {/* Header */}
            <div style={{
              padding: "1.25rem 1.5rem 0.75rem", borderBottom: "1px solid #E2E8F0",
              display: "flex", justifyContent: "space-between", alignItems: "center",
            }}>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "1.2rem", color: "#0F4C81" }}>
                Help & Instructions
              </div>
              <button onClick={onClose} style={{
                width: "32px", height: "32px", borderRadius: "8px", border: "none",
                background: "#F1F5F9", cursor: "pointer", fontSize: "1rem",
                display: "flex", alignItems: "center", justifyContent: "center",
                color: "#64748B", transition: "all 0.15s",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "#E2E8F0"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "#F1F5F9"; }}
              >✕</button>
            </div>

            {/* Tab bar */}
            <div style={{
              display: "flex", gap: "4px", padding: "0.5rem 1rem",
              borderBottom: "1px solid #E2E8F0", background: "#F8FAFC",
            }}>
              {TABS.map(t => (
                <button key={t.id} onClick={() => setTab(t.id)} style={{
                  flex: 1, padding: "0.45rem 0.5rem", border: "none", borderRadius: "8px",
                  background: tab === t.id ? "#0F4C81" : "transparent",
                  color: tab === t.id ? "#fff" : "#64748B",
                  fontSize: "0.72rem", fontWeight: tab === t.id ? 700 : 500,
                  cursor: "pointer", fontFamily: "'IBM Plex Mono', monospace",
                  transition: "all 0.15s", whiteSpace: "nowrap",
                }}>
                  <span style={{ marginRight: "0.3rem" }}>{t.icon}</span>
                  <span className="hide-mobile">{t.label}</span>
                </button>
              ))}
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.5rem 1.5rem" }}>
              {current.content.map((item, i) => (
                <motion.div
                  key={`${tab}-${i}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  style={{
                    display: "flex", gap: "0.85rem", padding: "0.85rem 0",
                    borderBottom: i < current.content.length - 1 ? "1px solid #F1F5F9" : "none",
                  }}
                >
                  <div style={{
                    width: "40px", height: "40px", borderRadius: "10px", flexShrink: 0,
                    background: "#F0F5FA", display: "flex", alignItems: "center",
                    justifyContent: "center", fontSize: "1.2rem",
                  }}>
                    {item.icon}
                  </div>
                  <div>
                    <div style={{
                      fontWeight: 700, fontSize: "0.85rem", color: "#1E293B",
                      marginBottom: "0.2rem", display: "flex", alignItems: "center", gap: "0.4rem",
                    }}>
                      {item.step && (
                        <span style={{
                          width: "18px", height: "18px", borderRadius: "50%", background: "#0F4C81",
                          color: "#fff", fontSize: "0.55rem", display: "inline-flex",
                          alignItems: "center", justifyContent: "center", fontWeight: 700,
                        }}>{item.step}</span>
                      )}
                      {item.title}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#64748B", lineHeight: 1.6 }}>
                      {item.desc}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
