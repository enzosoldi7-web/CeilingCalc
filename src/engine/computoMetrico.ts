import type { GridSegment } from '../types/ceiling';

export interface ComputoMetricoResult {
  dimensioni: {
    lunghezzaM: number;
    larghezzaM: number;
    superficieNettaM2: number;
    perimetroNettoM: number;
    plenumMm: number;
    taglioPendinoMm: number;
  };
  scartoPercent: number;
  fattoreScarto: number;
  pannelli60x60: {
    interi: number;
    tagliati: number;
    corpiIncassoSottratti: number;
    pezziNetti: number;
    pezziConScarto: number;
    m2Netti: number;
    m2ConScarto: number;
  };
  profiliPrimari: {
    lunghezzaBarraMm: number;
    numeroLinee: number;
    metriNetti: number;
    metriConScarto: number;
    barreNetti: number;
    barreConScarto: number;
  };
  profiliSecondari: {
    traversini1200Netti: number;
    traversini1200ConScarto: number;
    traversini600Netti: number;
    traversini600ConScarto: number;
    totalePezziNetti: number;
    totalePezziConScarto: number;
    metriNetti: number;
    metriConScarto: number;
  };
  angolariPerimetrali: {
    lunghezzaBarraMm: number;
    metriNetti: number;
    metriConScarto: number;
    barreNetti: number;
    barreConScarto: number;
  };
  pendini: {
    passoMm: number;
    pezziNetti: number;
    pezziConScarto: number;
    taglioStimatoMm: number;
  };
}

export interface BuildComputoFromMetricsInput {
  lunghezzaMm: number;
  larghezzaMm: number;
  areaNetM2: number;
  perimeterM: number;
  extraDropPerimeterM: number;
  plenumMm: number;
  taglioPendinoMm: number;
  fullTileCount: number;
  cutTileCount: number;
  fixtureCount: number;
  mainRunners: GridSegment[];
  crossTees1200: GridSegment[];
  crossTees600: GridSegment[];
  hangersCount: number;
  passoPendiniMm: number;
  lunghezzaBarraPrimariaMm: number;
  lunghezzaBarraAngolareMm: number;
  scartoPercent: number;
}

export function buildComputoFromStructuralMetrics(
  input: BuildComputoFromMetricsInput
): ComputoMetricoResult {
  const scarto = Math.max(0, input.scartoPercent);
  const fattoreScarto = 1 + scarto / 100;

  const pezziNettiPannelli = Math.max(0, input.fullTileCount - input.fixtureCount) + input.cutTileCount;
  const pezziConScartoPannelli = Math.ceil(pezziNettiPannelli * fattoreScarto);
  const m2NettiPannelli = pezziNettiPannelli * 0.36;
  const m2ConScartoPannelli = m2NettiPannelli * fattoreScarto;

  const barraPrimariaM = Math.max(1, input.lunghezzaBarraPrimariaMm / 1000);
  const primariMetriNetti = input.mainRunners.reduce((sum, seg) => sum + seg.lengthMm / 1000, 0);
  const primariMetriConScarto = primariMetriNetti * fattoreScarto;
  const primariBarreNetti = Math.ceil(primariMetriNetti / barraPrimariaM);
  const primariBarreConScarto = Math.ceil(primariMetriConScarto / barraPrimariaM);

  const t1200Netti = input.crossTees1200.length;
  const t1200ConScarto = Math.ceil(t1200Netti * fattoreScarto);
  const t600Netti = input.crossTees600.length;
  const t600ConScarto = Math.ceil(t600Netti * fattoreScarto);

  const secondariMetriNetti =
    input.crossTees1200.reduce((s, seg) => s + seg.lengthMm / 1000, 0) +
    input.crossTees600.reduce((s, seg) => s + seg.lengthMm / 1000, 0);
  const secondariMetriConScarto = secondariMetriNetti * fattoreScarto;

  const barraAngolareM = Math.max(1, input.lunghezzaBarraAngolareMm / 1000);
  const angolariMetriNetti = input.perimeterM + input.extraDropPerimeterM;
  const angolariMetriConScarto = angolariMetriNetti * fattoreScarto;
  const angolariBarreNetti = Math.ceil(angolariMetriNetti / barraAngolareM);
  const angolariBarreConScarto = Math.ceil(angolariMetriConScarto / barraAngolareM);

  const pendiniNetti = input.hangersCount;
  const pendiniConScarto = Math.ceil(pendiniNetti * fattoreScarto);

  return {
    dimensioni: {
      lunghezzaM: input.lunghezzaMm / 1000,
      larghezzaM: input.larghezzaMm / 1000,
      superficieNettaM2: input.areaNetM2,
      perimetroNettoM: angolariMetriNetti,
      plenumMm: input.plenumMm,
      taglioPendinoMm: input.taglioPendinoMm,
    },
    scartoPercent: scarto,
    fattoreScarto,
    pannelli60x60: {
      interi: input.fullTileCount,
      tagliati: input.cutTileCount,
      corpiIncassoSottratti: input.fixtureCount,
      pezziNetti: pezziNettiPannelli,
      pezziConScarto: pezziConScartoPannelli,
      m2Netti: m2NettiPannelli,
      m2ConScarto: m2ConScartoPannelli,
    },
    profiliPrimari: {
      lunghezzaBarraMm: input.lunghezzaBarraPrimariaMm,
      numeroLinee: input.mainRunners.length,
      metriNetti: primariMetriNetti,
      metriConScarto: primariMetriConScarto,
      barreNetti: primariBarreNetti,
      barreConScarto: primariBarreConScarto,
    },
    profiliSecondari: {
      traversini1200Netti: t1200Netti,
      traversini1200ConScarto: t1200ConScarto,
      traversini600Netti: t600Netti,
      traversini600ConScarto: t600ConScarto,
      totalePezziNetti: t1200Netti + t600Netti,
      totalePezziConScarto: t1200ConScarto + t600ConScarto,
      metriNetti: secondariMetriNetti,
      metriConScarto: secondariMetriConScarto,
    },
    angolariPerimetrali: {
      lunghezzaBarraMm: input.lunghezzaBarraAngolareMm,
      metriNetti: angolariMetriNetti,
      metriConScarto: angolariMetriConScarto,
      barreNetti: angolariBarreNetti,
      barreConScarto: angolariBarreConScarto,
    },
    pendini: {
      passoMm: input.passoPendiniMm,
      pezziNetti: pendiniNetti,
      pezziConScarto: pendiniConScarto,
      taglioStimatoMm: input.taglioPendinoMm,
    },
  };
}

/**
 * Calcola il computo metrico completo di un controsoffitto 60x60 partendo
 * direttamente dalle dimensioni in metri inserite dall'utente (scarto predefinito 5%).
 */
export function calcolaComputoDaDimensioni(
  lunghezzaM: number,
  larghezzaM: number,
  altezzaStanzaM = 3.2,
  altezzaControsoffittoM = 2.7,
  scartoPercent = 5
): ComputoMetricoResult {
  const L = Math.max(0.6, Number.isFinite(lunghezzaM) ? lunghezzaM : 0.6);
  const W = Math.max(0.6, Number.isFinite(larghezzaM) ? larghezzaM : 0.6);
  const Lmm = Math.round(L * 1000);
  const Wmm = Math.round(W * 1000);

  const scarto = Math.max(0, Math.min(25, Number.isFinite(scartoPercent) ? scartoPercent : 5));
  const fattoreScarto = 1 + scarto / 100;

  const plenumMm = Math.max(80, Math.round((altezzaStanzaM - altezzaControsoffittoM) * 1000));
  const taglioPendinoMm = Math.max(100, plenumMm + 80);

  // Pannelli 600x600 mm
  const nx = Math.ceil(Lmm / 600);
  const ny = Math.ceil(Wmm / 600);
  const fullX = Math.floor(Lmm / 600);
  const fullY = Math.floor(Wmm / 600);
  const interi = fullX * fullY;
  const tagliati = Math.max(0, nx * ny - interi);
  const pezziNetti = interi + tagliati;
  const pezziConScarto = Math.ceil(pezziNetti * fattoreScarto);
  const m2Netti = pezziNetti * 0.36;
  const m2ConScarto = m2Netti * fattoreScarto;

  // Profili primari (passo 1200 mm, lunghezza barra 3600 mm)
  const lunghezzaBarraPrimariaMm = 3600;
  const numeroLineePrimarie = Math.max(1, Math.floor((Wmm - 1) / 1200));
  const primariMetriNetti = numeroLineePrimarie * L;
  const primariMetriConScarto = primariMetriNetti * fattoreScarto;
  const primariBarreNetti = Math.ceil(primariMetriNetti / 3.6);
  const primariBarreConScarto = Math.ceil(primariMetriConScarto / 3.6);

  // Profili secondari: traversini 1200 mm tra linee primarie e traversini 600 mm intermedi
  const numeroCampate1200 = Math.ceil(Wmm / 1200);
  const t1200Netti = Math.max(0, nx - 1) * numeroCampate1200;
  const t1200ConScarto = Math.ceil(t1200Netti * fattoreScarto);

  const righeIntermedie600 = Math.max(0, ny - 1 - numeroLineePrimarie);
  const t600Netti = nx * righeIntermedie600;
  const t600ConScarto = Math.ceil(t600Netti * fattoreScarto);

  const secondariMetriNetti =
    Math.max(0, nx - 1) * W + righeIntermedie600 * L;
  const secondariMetriConScarto = secondariMetriNetti * fattoreScarto;

  // Angolari perimetrali (barre da 3000 mm)
  const lunghezzaBarraAngolareMm = 3000;
  const superficieNettaM2 = L * W;
  const perimetroNettoM = 2 * (L + W);
  const angolariMetriConScarto = perimetroNettoM * fattoreScarto;
  const angolariBarreNetti = Math.ceil(perimetroNettoM / 3.0);
  const angolariBarreConScarto = Math.ceil(angolariMetriConScarto / 3.0);

  // Pendini di sospensione lungo ogni profilo primario (passo 1200 mm)
  const passoPendiniMm = 1200;
  const pendiniPerLinea = Math.max(1, Math.ceil(Lmm / passoPendiniMm));
  const pendiniNetti = numeroLineePrimarie * pendiniPerLinea;
  const pendiniConScarto = Math.ceil(pendiniNetti * fattoreScarto);

  return {
    dimensioni: {
      lunghezzaM: L,
      larghezzaM: W,
      superficieNettaM2,
      perimetroNettoM,
      plenumMm,
      taglioPendinoMm,
    },
    scartoPercent: scarto,
    fattoreScarto,
    pannelli60x60: {
      interi,
      tagliati,
      corpiIncassoSottratti: 0,
      pezziNetti,
      pezziConScarto,
      m2Netti,
      m2ConScarto,
    },
    profiliPrimari: {
      lunghezzaBarraMm: lunghezzaBarraPrimariaMm,
      numeroLinee: numeroLineePrimarie,
      metriNetti: primariMetriNetti,
      metriConScarto: primariMetriConScarto,
      barreNetti: primariBarreNetti,
      barreConScarto: primariBarreConScarto,
    },
    profiliSecondari: {
      traversini1200Netti: t1200Netti,
      traversini1200ConScarto: t1200ConScarto,
      traversini600Netti: t600Netti,
      traversini600ConScarto: t600ConScarto,
      totalePezziNetti: t1200Netti + t600Netti,
      totalePezziConScarto: t1200ConScarto + t600ConScarto,
      metriNetti: secondariMetriNetti,
      metriConScarto: secondariMetriConScarto,
    },
    angolariPerimetrali: {
      lunghezzaBarraMm: lunghezzaBarraAngolareMm,
      metriNetti: perimetroNettoM,
      metriConScarto: angolariMetriConScarto,
      barreNetti: angolariBarreNetti,
      barreConScarto: angolariBarreConScarto,
    },
    pendini: {
      passoMm: passoPendiniMm,
      pezziNetti: pendiniNetti,
      pezziConScarto: pendiniConScarto,
      taglioStimatoMm: taglioPendinoMm,
    },
  };
}
