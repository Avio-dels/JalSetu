import { useCallback } from "react";
import { C, BUILDING_TYPES, fieldWrap, labelStyle, noteStyle } from "../../constants";
import { SecTitle, StableInput, StableSelect } from "../ui";

export default function Step3Panel({ buildingType, setBuildingType, population, setPopulation, customLPCD, setCustomLPCD,
  _lpcd, _nonPotablePct, dailyDemand, annualDemand, supplyRatio }) {
  const onPop = useCallback((v) => setPopulation(v), [setPopulation]);
  const onLPCD = useCallback((v) => setCustomLPCD(v), [setCustomLPCD]);
  return (
    <div>
      <SecTitle icon="👥">How many people use water here?</SecTitle>

      <div style={fieldWrap}>
        <label style={labelStyle}>Building Type</label>
        <StableSelect value={buildingType} onChange={setBuildingType} options={Object.keys(BUILDING_TYPES)} />
        <div style={noteStyle}>Sets default water usage per person</div>
      </div>

      <div style={{ background:`${C.monsoonBlue}08`, border:`1px solid ${C.monsoonBlue}20`, borderRadius:"9px", padding:"0.85rem 1rem", marginBottom:"1.15rem" }}>
        <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.45rem", fontWeight:700 }}>📊 Default for {buildingType}</div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem", marginBottom:"0.2rem" }}>
          <span style={{ color:C.structGrey }}>Water per person</span>
          <strong style={{ color:C.monsoonBlue }}>{BUILDING_TYPES[buildingType].lpcd} litres/day</strong>
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem" }}>
          <span style={{ color:C.structGrey }}>Non-drinking use</span>
          <strong style={{ color:C.wseViolet }}>{(BUILDING_TYPES[buildingType].nonPotablePct * 100).toFixed(0)}%</strong>
        </div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Number of People</label>
        <StableInput key="population" initialValue={population} onCommit={onPop} suffix="people" placeholder="e.g. 6" />
        <div style={noteStyle}>How many people use water here daily?</div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Custom Water Usage (optional)</label>
        <StableInput key="customLPCD" initialValue={customLPCD} onCommit={onLPCD} suffix="L/day" placeholder={`Default: ${BUILDING_TYPES[buildingType].lpcd}`} />
        <div style={noteStyle}>Leave blank to use the default for {buildingType}</div>
      </div>

      <div style={{ background:`${C.aquiferTeal}0d`, border:`1px dashed ${C.aquiferTeal}40`, borderRadius:"9px", padding:"0.85rem 1rem" }}>
        <div style={{ fontSize:"0.62rem", color:C.aquiferTeal, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.4rem", fontWeight:700 }}>💧 Water Needs Summary</div>
        {[
          ["Daily Water Need",      `${(dailyDemand * 1000).toFixed(0)} litres/day`, C.soilAmber],
          ["Annual Water Need",     `${annualDemand.toFixed(0)} m³/year`,          C.soilAmber],
          ["Rain Coverage", supplyRatio >= 1 ? "Rain can cover all your needs ✓" : `Rain covers ${(supplyRatio * 100).toFixed(0)}% of your needs`, supplyRatio >= 1 ? C.rechargeGreen : C.overflowRed],
        ].map(([k, v, col]) => (
          <div key={k} style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem", marginBottom:"0.2rem" }}>
            <span style={{ color:C.structGrey }}>{k}</span>
            <strong style={{ color:col }}>{v}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
