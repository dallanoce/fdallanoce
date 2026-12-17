/* ==========================================================================
   PIANO FERIE — ferie, ROL ed ex festività, in ore

   Struttura del file:
     1. PARAMETRI   — voci, valori di partenza, festività, regole
     2. CALCOLO     — funzioni pure: dati dentro, risultato fuori
     3. INTERFACCIA — campi, calendario, riepiloghi, eventi

   DUE LINGUE, UN FILE SOLO
   Questo file serve sia /it/strumenti/ferie/ sia /en/tools/leave-planner/.
   Le due pagine hanno gli stessi id proprio per questo: il conto esiste una
   volta sola.

   COME RAGIONA
   È la logica della busta paga. Ognuna delle tre voci matura ogni mese un
   dodicesimo della sua quota annua. Il saldo di un mese è il residuo
   dell'anno prima, più tutto quello maturato da gennaio, meno tutto quello
   goduto da gennaio: sono le quattro righe che il cedolino stampa per ferie,
   ROL ed ex festività, e il riepilogo sotto ogni mese le rifà uguali.

   In cima alla pagina il tool tira le somme rispetto a oggi: quanto è
   maturato e quanto è stato usato fino a oggi, quanto è in programma da
   domani in poi, quanto resta a fine anno.

   COSA SI SALVA
   In localStorage, un piano per ogni anno. Dentro ci sono solo numeri,
   date e chiavi ("ferie", "rol", "exfest"), mai testo tradotto: lo stesso
   piano si legge dalla pagina italiana e da quella inglese, che stanno
   sullo stesso dominio.
   ========================================================================== */


/* --------------------------------------------------------------------------
   1. PARAMETRI
   -------------------------------------------------------------------------- */

const CHIAVE_ARCHIVIO = "ferie";   /* dove si salva il piano */

/* Le tre voci. L'ordine di ORDINE_VOCI è l'ordine in cui compaiono
   ovunque: colonne delle tabelle, caselle dei giorni, pennello.

   "sigla" è quello che si legge dentro la casella di un giorno, dove sul
   telefono c'è posto per quattro o cinque caratteri. "breve" serve alle
   tabelline dei mesi, che sono strette.

   "termine" marca i nomi che restano in italiano anche nella pagina
   inglese, perché un equivalente inglese non c'è: lì vanno chiusi in
   <span lang="it">, così un lettore di schermo li pronuncia in italiano. */
const VOCI = {
  ferie: {
    nome:  { it: "Ferie",        en: "Annual leave" },
    breve: { it: "Ferie",        en: "Leave" },
    sigla: { it: "F",            en: "AL" },
    termine: false,
  },
  rol: {
    nome:  { it: "ROL",          en: "ROL" },
    breve: { it: "ROL",          en: "ROL" },
    sigla: { it: "R",            en: "R" },
    termine: true,
  },
  exfest: {
    nome:  { it: "Ex festività", en: "Ex festività" },
    breve: { it: "Ex fest.",     en: "Ex fest." },
    sigla: { it: "EF",           en: "EF" },
    termine: true,
  },
};
const ORDINE_VOCI = ["ferie", "rol", "exfest"];

/* Valori di partenza, gli stessi del modello Excel da cui nasce il tool:
   22 giorni di ferie, 72 ore di ROL, 4 giorni di ex festività, tutto con
   giornate da 8 ore. Sono un esempio da sostituire con i propri: i numeri
   veri li dice il contratto, o la busta paga. */
const PREDEFINITI = {
  oreGiorno: 8,
  annue: { ferie: 176, rol: 72, exfest: 32 },
};

/* Il mese dell'assunzione matura per intero se ci si lavora almeno
   questi giorni di calendario, altrimenti non matura niente. È la regola
   della maggior parte dei contratti nazionali ("la frazione di mese di
   almeno 15 giorni vale come mese intero"); se il tuo dice altro, si
   cambia qui. */
const SOGLIA_GIORNI_MESE = 15;

/* I giorni della settimana in cui si lavora, nella numerazione di
   Date.getDay(): 0 è domenica, 6 è sabato. Gli altri giorni nel
   calendario non si possono segnare. Per chi lavora anche il sabato,
   basta aggiungere il 6. */
const GIORNI_LAVORATIVI = [1, 2, 3, 4, 5];

/* Gli anni che il campo "Anno" accetta. È solo una rete contro un errore
   di battitura: il calcolo funziona con qualsiasi anno. */
const ANNO_MINIMO = 2000;
const ANNO_MASSIMO = 2100;

/* --- Festività nazionali --------------------------------------------------

   Quelle a data fissa, come mese-giorno. "dal" dice da che anno valgono:
   San Francesco è tornato festa nazionale con la legge 151 del 2025, dal
   2026 in poi. Il santo patrono della propria città non c'è, perché
   cambia da comune a comune. */
const FESTE_FISSE = [
  { data: "01-01", nome: { it: "Capodanno",               en: "New Year's Day" } },
  { data: "01-06", nome: { it: "Epifania",                en: "Epiphany" } },
  { data: "04-25", nome: { it: "Festa della Liberazione", en: "Liberation Day" } },
  { data: "05-01", nome: { it: "Festa dei lavoratori",    en: "Labour Day" } },
  { data: "06-02", nome: { it: "Festa della Repubblica",  en: "Republic Day" } },
  { data: "08-15", nome: { it: "Ferragosto",              en: "Assumption Day" } },
  { data: "10-04", nome: { it: "San Francesco d'Assisi",  en: "St Francis of Assisi" }, dal: 2026 },
  { data: "11-01", nome: { it: "Ognissanti",              en: "All Saints' Day" } },
  { data: "12-08", nome: { it: "Immacolata Concezione",   en: "Immaculate Conception" } },
  { data: "12-25", nome: { it: "Natale",                  en: "Christmas Day" } },
  { data: "12-26", nome: { it: "Santo Stefano",           en: "St Stephen's Day" } },
];

/* Quelle che si spostano con la Pasqua: quanti giorni dopo Pasqua cadono. */
const FESTE_MOBILI = [
  { dopoPasqua: 0, nome: { it: "Pasqua",             en: "Easter Sunday" } },
  { dopoPasqua: 1, nome: { it: "Lunedì dell'Angelo", en: "Easter Monday" } },
];


/* --------------------------------------------------------------------------
   2. CALCOLO — nessun riferimento al DOM da qui alla fine della sezione
   -------------------------------------------------------------------------- */

/* Accetta sia la virgola sia il punto come separatore decimale: chi scrive
   "7,5" e chi scrive "7.5" intende la stessa cosa. */
function num(v) {
  const n = parseFloat(String(v).replace(",", "."));
  return isFinite(n) ? n : 0;
}

/* --- date -----------------------------------------------------------------

   Le date viaggiano come testo "2027-01-04" e non come oggetti Date. Due
   ragioni. In questo formato si confrontano con < e > come stringhe, e
   l'ordine alfabetico è quello del calendario. E non c'è nessun fuso orario
   di mezzo: new Date("2027-01-04") vorrebbe dire mezzanotte a Greenwich,
   che in Italia è già l'una, e un giorno sbagliato in certi casi limite.
   Quando serve un oggetto Date si costruisce con anno, mese e giorno
   separati, che il browser legge nell'ora locale. */

/* Il mese va da 0 (gennaio) a 11 (dicembre), come in Date. */
function isoData(anno, mese, giorno) {
  return anno + "-" + String(mese + 1).padStart(2, "0") + "-" + String(giorno).padStart(2, "0");
}

function daIso(iso) {
  return new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}

/* Il giorno 0 del mese dopo è l'ultimo giorno di questo. */
function giorniNelMese(anno, mese) {
  return new Date(anno, mese + 1, 0).getDate();
}

/* La domenica di Pasqua, con l'algoritmo detto "anonimo gregoriano"
   (Meeus/Jones/Butcher): solo aritmetica intera, valido per qualsiasi anno
   del calendario gregoriano. Le lettere sono quelle della formula
   pubblicata, per poterla confrontare riga per riga. */
function pasqua(anno) {
  const a = anno % 19;
  const b = Math.floor(anno / 100);
  const c = anno % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31);     /* 3 = marzo, 4 = aprile */
  const giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(anno, mese - 1, giorno);
}

/* Le festività nazionali di un anno: { "2027-01-01": { it, en }, ... } */
function festivita(anno) {
  const feste = {};

  FESTE_FISSE.forEach(function (f) {
    if (f.dal && anno < f.dal) return;
    feste[anno + "-" + f.data] = f.nome;
  });

  const p = pasqua(anno);
  FESTE_MOBILI.forEach(function (f) {
    const d = new Date(p.getFullYear(), p.getMonth(), p.getDate() + f.dopoPasqua);
    feste[isoData(d.getFullYear(), d.getMonth(), d.getDate())] = f.nome;
  });

  return feste;
}

/* Che giorno è, per il piano. Solo un giorno "lavorativo" si può segnare,
   e solo le ore dei giorni lavorativi entrano nei conti:
     "festa"      — festività nazionale
     "riposo"     — sabato, domenica, o un altro giorno fuori da GIORNI_LAVORATIVI
     "fuori"      — prima della data di assunzione
     "lavorativo" — tutto il resto */
function tipoGiorno(iso, feste, assunzione) {
  if (feste[iso]) return "festa";
  if (GIORNI_LAVORATIVI.indexOf(daIso(iso).getDay()) === -1) return "riposo";
  if (assunzione && iso < assunzione) return "fuori";
  return "lavorativo";
}

/* Quanto del mese matura: 1 se matura per intero, 0 se non matura.
   Senza data di assunzione si è assunti da sempre. Con una data, i mesi
   prima non maturano, quelli dopo sì, e il mese stesso dipende da quanti
   giorni ci si lavora (SOGLIA_GIORNI_MESE). */
function quotaMese(anno, mese, assunzione) {
  if (!assunzione) return 1;

  const ultimo = giorniNelMese(anno, mese);
  if (assunzione <= isoData(anno, mese, 1)) return 1;
  if (assunzione > isoData(anno, mese, ultimo)) return 0;

  const giornoAssunzione = Number(assunzione.slice(8, 10));
  const giorniLavorati = ultimo - giornoAssunzione + 1;
  return giorniLavorati >= SOGLIA_GIORNI_MESE ? 1 : 0;
}

/* Un oggetto con le tre voci a zero, e le operazioni che servono su questi
   oggetti. Scritte una volta qui per non ripetere tre volte ogni somma. */
function zeri() {
  return { ferie: 0, rol: 0, exfest: 0 };
}

function copia(o) {
  return { ferie: o.ferie, rol: o.rol, exfest: o.exfest };
}

/* Aggiunge la colonna "totale", che si legge solo nel riepilogo in cima. */
function conTotale(o) {
  return { ferie: o.ferie, rol: o.rol, exfest: o.exfest, totale: o.ferie + o.rol + o.exfest };
}

/* IL CALCOLO.

   piano: {
     anno, oreGiorno,
     assunzione: "2027-03-10" oppure "",
     annue:   { ferie, rol, exfest }   ore che maturano in un anno intero
     residui: { ferie, rol, exfest }   saldo di fine dicembre dell'anno prima
     giorni:  { "2027-01-04": { ferie: 8 }, ... }   ore segnate, per giorno
   }
   oggi: la data di riferimento, "2026-12-17". Il giorno stesso conta come
   già passato: un'ora presa oggi è un'ora usata.

   Restituisce:
     mesi[0..11]: per ogni mese le ore usate nel mese e le quattro righe
                  della busta paga (residuo, maturato e goduto da gennaio,
                  saldo), ogni riga con le tre voci
     sintesi:     i totali a oggi e a fine anno, ogni riga con le tre voci
                  più il totale
     nienteMatura: true se con la data di assunzione nell'anno non matura
                   nessun mese */
function calcola(piano, oggi) {
  const anno = piano.anno;
  const feste = festivita(anno);

  /* 1. Quanto matura ogni mese. */
  const quotaMensile = zeri();
  ORDINE_VOCI.forEach(function (v) {
    quotaMensile[v] = Math.max(0, piano.annue[v]) / 12;
  });

  const maturaMese = [];
  for (let m = 0; m < 12; m++) maturaMese.push(quotaMese(anno, m, piano.assunzione));

  /* 2. Le ore segnate: per mese, e divise fra già usate e in programma. */
  const usateMese = [];
  for (let m = 0; m < 12; m++) usateMese.push(zeri());
  const usato = zeri();
  const pianificato = zeri();

  Object.keys(piano.giorni).forEach(function (iso) {
    if (Number(iso.slice(0, 4)) !== anno) return;
    if (tipoGiorno(iso, feste, piano.assunzione) !== "lavorativo") return;

    const mese = Number(iso.slice(5, 7)) - 1;
    const ore = piano.giorni[iso];
    ORDINE_VOCI.forEach(function (v) {
      const h = ore[v] || 0;
      usateMese[mese][v] += h;
      if (iso <= oggi) usato[v] += h;
      else pianificato[v] += h;
    });
  });

  /* 3. La busta paga di ogni mese. Maturato e goduto sono progressivi da
        gennaio, come li stampa il cedolino; il saldo si ricava da loro. */
  const mesi = [];
  const maturato = zeri();
  const goduto = zeri();
  const maturatoOggi = zeri();

  for (let m = 0; m < 12; m++) {
    const saldo = zeri();
    ORDINE_VOCI.forEach(function (v) {
      maturato[v] += quotaMensile[v] * maturaMese[m];
      goduto[v] += usateMese[m][v];
      saldo[v] = piano.residui[v] + maturato[v] - goduto[v];

      /* La quota di un mese conta come maturata dal primo giorno del mese,
         perché in busta paga compare in quel mese. */
      if (isoData(anno, m, 1) <= oggi) maturatoOggi[v] += quotaMensile[v] * maturaMese[m];
    });

    mesi.push({
      usate: usateMese[m],
      residuo: copia(piano.residui),
      maturato: copia(maturato),
      goduto: copia(goduto),
      saldo: saldo,
    });
  }

  /* 4. Le somme rispetto a oggi. Si leggono dall'alto in basso come un
        estratto conto: ogni saldo è la riga sopra più o meno quella prima. */
  const saldoOggi = zeri();
  const daMaturare = zeri();
  const saldoFine = zeri();
  ORDINE_VOCI.forEach(function (v) {
    saldoOggi[v] = piano.residui[v] + maturatoOggi[v] - usato[v];
    daMaturare[v] = maturato[v] - maturatoOggi[v];
    saldoFine[v] = saldoOggi[v] + daMaturare[v] - pianificato[v];
  });

  return {
    mesi: mesi,
    sintesi: {
      residuo: conTotale(piano.residui),
      maturatoOggi: conTotale(maturatoOggi),
      usatoOggi: conTotale(usato),
      saldoOggi: conTotale(saldoOggi),
      daMaturare: conTotale(daMaturare),
      pianificato: conTotale(pianificato),
      saldoFine: conTotale(saldoFine),
      maturatoAnno: conTotale(maturato),
    },
    nienteMatura: maturaMese.every(function (q) { return q === 0; }),
  };
}


/* --------------------------------------------------------------------------
   3. INTERFACCIA
   -------------------------------------------------------------------------- */

const $ = function (id) { return document.getElementById(id); };

/* --- archivio: lettura e scrittura ----------------------------------------

   L'archivio è { anno, anni: { "2027": piano, "2028": piano } }. "anno" è
   l'ultimo anno aperto, quello che si ritrova alla visita dopo. Il piano di
   un anno non contiene l'anno stesso: è la chiave sotto cui sta. */

function oggiIso() {
  const d = new Date();
  return isoData(d.getFullYear(), d.getMonth(), d.getDate());
}

/* Il piano di un anno mai aperto. Prende ore di una giornata, assunzione e
   quote annue dall'anno da cui si arriva, se c'è, perché di solito il
   contratto è lo stesso; residui e ore segnate partono invece da zero. */
function pianoNuovo(modello) {
  return {
    oreGiorno: modello ? modello.oreGiorno : PREDEFINITI.oreGiorno,
    assunzione: modello ? modello.assunzione : "",
    annue: copia(modello ? modello.annue : PREDEFINITI.annue),
    residui: zeri(),
    giorni: {},
  };
}

/* Rilegge un piano da localStorage tenendo solo quello che si conosce, con
   i tipi giusti. Un campo mancante o rovinato prende il valore di partenza
   invece di rompere i conti. */
function pianoPulito(letto) {
  const piano = pianoNuovo(null);
  if (!letto || typeof letto !== "object") return piano;

  if (num(letto.oreGiorno) > 0) piano.oreGiorno = num(letto.oreGiorno);
  if (/^\d{4}-\d{2}-\d{2}$/.test(letto.assunzione)) piano.assunzione = letto.assunzione;

  ORDINE_VOCI.forEach(function (v) {
    if (letto.annue && letto.annue[v] != null) piano.annue[v] = num(letto.annue[v]);
    if (letto.residui && letto.residui[v] != null) piano.residui[v] = num(letto.residui[v]);
  });

  const giorni = letto.giorni && typeof letto.giorni === "object" ? letto.giorni : {};
  Object.keys(giorni).forEach(function (iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const ore = {};
    ORDINE_VOCI.forEach(function (v) {
      const h = num(giorni[iso] && giorni[iso][v]);
      if (h > 0) ore[v] = h;
    });
    if (Object.keys(ore).length) piano.giorni[iso] = ore;
  });

  return piano;
}

/* true se c'era già qualcosa di salvato: serve a decidere se aprire il
   pannello dei dati di partenza, che a chi torna non serve vedere aperto. */
let eraSalvato = false;

function leggiArchivio() {
  const vuoto = { anno: new Date().getFullYear(), anni: {} };

  let testo = null;
  try {
    testo = localStorage.getItem(CHIAVE_ARCHIVIO);
  } catch (e) {
    return vuoto;   /* navigazione privata o storage negato: pazienza */
  }
  if (!testo) return vuoto;

  try {
    const letto = JSON.parse(testo);
    if (!letto || typeof letto.anni !== "object") return vuoto;

    const archivio = { anno: vuoto.anno, anni: {} };
    Object.keys(letto.anni).forEach(function (a) {
      if (/^\d{4}$/.test(a)) archivio.anni[a] = pianoPulito(letto.anni[a]);
    });
    const anno = parseInt(letto.anno, 10);
    if (anno >= ANNO_MINIMO && anno <= ANNO_MASSIMO) archivio.anno = anno;

    eraSalvato = Object.keys(archivio.anni).length > 0;
    return archivio;
  } catch (e) {
    return vuoto;   /* archivio illeggibile: si riparte dai valori di partenza */
  }
}

/* Si salva subito a ogni modifica, senza ritardo: i clic sul calendario
   sono pochi e distinti, e un salvataggio rimandato si perderebbe se la
   pagina venisse chiusa un attimo dopo l'ultimo clic. */
function salva() {
  try {
    localStorage.setItem(CHIAVE_ARCHIVIO, JSON.stringify(archivio));
  } catch (e) {
    /* spazio esaurito o storage negato: il tool funziona lo stesso */
  }
}

const archivio = leggiArchivio();

/* Il piano dell'anno aperto. Alla prima visita non c'è ancora, e nasce
   con i valori di partenza; gli anni aperti dopo nascono in cambiaAnno(). */
function pianoCorrente() {
  const chiave = String(archivio.anno);
  if (!archivio.anni[chiave]) archivio.anni[chiave] = pianoNuovo(null);
  return archivio.anni[chiave];
}

/* Il piano nella forma che vuole calcola(): con l'anno dentro. */
function pianoPerCalcolo() {
  return Object.assign({ anno: archivio.anno }, pianoCorrente());
}

/* Il pennello: cosa segna un clic su un giorno, e quante ore. Vive solo in
   memoria, come lo strumento scelto in un programma di disegno. */
const pennello = { voce: "ferie", ore: pianoCorrente().oreGiorno };


/* --- formattazione -------------------------------------------------------- */

/* Il locale segue la lingua della pagina: mai scritto a mano. */
const formatoOre = new Intl.NumberFormat(I18N.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatoBreve = new Intl.NumberFormat(I18N.locale, { maximumFractionDigits: 2 });
const formatoCampo = new Intl.NumberFormat(I18N.locale, { maximumFractionDigits: 2, useGrouping: false });
const formatoGiorni = new Intl.NumberFormat(I18N.locale, { maximumFractionDigits: 1 });

const formatoMese = new Intl.DateTimeFormat(I18N.locale, { month: "long" });
const formatoSettimana = new Intl.DateTimeFormat(I18N.locale, { weekday: "short" });
const formatoLungo = new Intl.DateTimeFormat(I18N.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const formatoData = new Intl.DateTimeFormat(I18N.locale, { day: "numeric", month: "long", year: "numeric" });

/* I resti infinitesimali dei conti con i decimali (176 / 12 × 12 fa
   176,00000000000003) non devono diventare un "-0,00" in tabella: sotto
   il mezzo centesimo un numero vale zero. */
function pulito(x) {
  return Math.abs(x) < 0.005 ? 0 : x;
}

function negativo(x) {
  return pulito(x) < 0;
}

function ore(x) { return formatoOre.format(pulito(x)); }
function oreBrevi(x) { return formatoBreve.format(pulito(x)); }

/* "pari a 22 giorni": le ore divise per la giornata intera. */
function testoGiorni(x) {
  const g = pulito(x) / pianoCorrente().oreGiorno;
  const testo = formatoGiorni.format(g);
  const uno = Math.abs(Math.round(g * 10)) === 10;
  return I18N.t({
    it: "pari a " + testo + (uno ? " giorno" : " giorni"),
    en: "equal to " + testo + (uno ? " day" : " days"),
  });
}

/* "gennaio" → "Gennaio": Intl scrive i mesi italiani in minuscolo, e qui
   fanno da titolo. In inglese la maiuscola c'è già. */
function maiuscola(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* Il nome di una voce come HTML. Nella pagina inglese "ROL" ed "ex
   festività" restano parole italiane, e lo si dice al lettore di schermo. */
function nomeVoce(chiave, breve) {
  const voce = VOCI[chiave];
  const testo = esc(I18N.t(breve ? voce.breve : voce.nome));
  return voce.termine && I18N.lingua !== "it" ? '<span lang="it">' + testo + "</span>" : testo;
}

/* Lo stesso nome come testo semplice, per gli attributi (aria-label). */
function nomeVoceTesto(chiave) {
  return I18N.t(VOCI[chiave].nome);
}


/* --- riepilogo in cima ---------------------------------------------------- */

/* Le righe del riepilogo, nell'ordine di un estratto conto: il segno a
   sinistra dice come si passa da una riga all'altra. */
const RIGHE_SINTESI = [
  { chiave: "residuo",      segno: "",  nome: { it: "Residuo dell'anno prima", en: "Carried over from last year" } },
  { chiave: "maturatoOggi", segno: "+", nome: { it: "Maturato a oggi",         en: "Accrued to date" } },
  { chiave: "usatoOggi",    segno: "−", nome: { it: "Usato a oggi",            en: "Used to date" } },
  { chiave: "saldoOggi",    segno: "=", nome: { it: "Saldo a oggi",            en: "Balance today" }, saldo: true },
  { chiave: "daMaturare",   segno: "+", nome: { it: "Ancora da maturare",      en: "Still to accrue" } },
  { chiave: "pianificato",  segno: "−", nome: { it: "In programma",            en: "Planned" } },
  { chiave: "saldoFine",    segno: "=", nome: { it: "Saldo a fine anno",       en: "Balance at year end" }, saldo: true },
];

/* Una cella di ore. I saldi sotto zero si colorano: sono la cosa da
   vedere per prima. */
function cellaOre(x, eSaldo) {
  const classe = "table__num" + (eSaldo && negativo(x) ? " table__neg" : "");
  return '<td class="' + classe + '">' + ore(x) + "</td>";
}

function disegnaRiferimento() {
  const anno = archivio.anno;
  const oggi = new Date();
  let testo;

  if (anno > oggi.getFullYear()) {
    testo = I18N.t({
      it: "Il " + anno + " non è ancora cominciato: tutte le ore segnate sono in programma, e a oggi non è maturato niente.",
      en: anno + " has not started yet: every hour marked is planned, and nothing has accrued so far.",
    });
  } else if (anno < oggi.getFullYear()) {
    testo = I18N.t({
      it: "Il " + anno + " è finito: tutte le ore segnate contano come usate, e il maturato è quello dell'anno intero.",
      en: anno + " is over: every hour marked counts as used, and the whole year has accrued.",
    });
  } else {
    testo = I18N.t({
      it: "Situazione a oggi, " + formatoData.format(oggi) + ". Le ore segnate fino a oggi compreso sono usate, quelle da domani in poi sono in programma.",
      en: "Position as of today, " + formatoData.format(oggi) + ". Hours marked up to and including today are used; those from tomorrow on are planned.",
    });
  }
  $("riferimento").textContent = testo;
}

function disegnaStat(idValore, idNota, x) {
  $(idValore).textContent = ore(x) + " h";
  $(idNota).textContent = testoGiorni(x);
}

function disegnaSintesi(r) {
  const s = r.sintesi;

  disegnaStat("tot-maturato", "nota-maturato", s.maturatoOggi.totale);
  disegnaStat("tot-usato", "nota-usato", s.usatoOggi.totale);
  disegnaStat("tot-pianificato", "nota-pianificato", s.pianificato.totale);
  disegnaStat("tot-fine", "nota-fine", s.saldoFine.totale);

  /* Il riquadro del saldo finale passa all'ambra se va sotto zero. */
  const sotto = negativo(s.saldoFine.totale);
  $("riquadro-fine").classList.toggle("stat--hero", !sotto);
  $("riquadro-fine").classList.toggle("stat--warn", sotto);

  $("tab-sintesi").tBodies[0].innerHTML = RIGHE_SINTESI.map(function (riga) {
    const valori = s[riga.chiave];
    const celle = ORDINE_VOCI.concat("totale").map(function (v) {
      return cellaOre(valori[v], riga.saldo || riga.chiave === "residuo");
    }).join("");
    return '<tr' + (riga.saldo ? ' class="table__row--total"' : "") + ">" +
      '<th scope="row"><span class="table__segno" aria-hidden="true">' + riga.segno + "</span>" +
      esc(I18N.t(riga.nome)) + "</th>" + celle + "</tr>";
  }).join("");

  disegnaAvvisi(r);
}

function disegnaAvvisi(r) {
  const avvisi = [];
  const piano = pianoCorrente();

  if (r.nienteMatura) {
    avvisi.push(I18N.t({
      it: "Con l'assunzione il " + formatoData.format(daIso(piano.assunzione)) + ", nel " + archivio.anno + " non matura niente.",
      en: "With a start date of " + formatoData.format(daIso(piano.assunzione)) + ", nothing accrues in " + archivio.anno + ".",
    }));
  }

  ORDINE_VOCI.forEach(function (v) {
    const x = r.sintesi.saldoFine[v];
    if (!negativo(x)) return;
    avvisi.push(nomeVoce(v) + I18N.t({
      it: ": con quello che hai in programma, a fine anno saresti sotto di " + ore(-x) + " h.",
      en: ": with what you have planned, you would be " + ore(-x) + " h short at year end.",
    }));
  });

  const nodo = $("avvisi");
  nodo.hidden = avvisi.length === 0;
  nodo.innerHTML = avvisi.map(function (a) { return "<p>" + a + "</p>"; }).join("");
}

/* Il saldo di fine anno ripetuto nella barra del pennello, che resta in
   vista mentre si scorrono i mesi: chi segna una settimana in ottobre
   vede subito che cosa gli resta, senza tornare in cima. */
function disegnaSaldoPennello(r) {
  /* Le sigle tengono la riga corta abbastanza da starci sul telefono. Chi
     usa un lettore di schermo sente il nome intero al posto della sigla. */
  const voci = ORDINE_VOCI.map(function (v) {
    const x = r.sintesi.saldoFine[v];
    return '<span class="pennello__sigla tipo--' + v + '" aria-hidden="true">' + esc(I18N.t(VOCI[v].sigla)) + "</span>" +
      '<span class="visually-hidden">' + esc(nomeVoceTesto(v)) + "</span> " +
      '<b class="' + (negativo(x) ? "pennello__neg" : "") + '">' + oreBrevi(x) + " h</b>";
  });
  $("pennello-saldo").innerHTML =
    esc(I18N.t({ it: "A fine anno", en: "At year end" })) + " · " + voci.join(" · ");
}


/* --- calendario ----------------------------------------------------------- */

/* Le intestazioni dei giorni della settimana, da lunedì a domenica, scritte
   da Intl nella lingua della pagina. Il 1° gennaio 2024 era un lunedì. */
function intestazioniSettimana() {
  let html = "";
  for (let i = 0; i < 7; i++) {
    html += '<span class="cal__dow" aria-hidden="true">' + esc(formatoSettimana.format(new Date(2024, 0, 1 + i))) + "</span>";
  }
  return html;
}

/* Le ore segnate in un giorno, una riga per voce. */
function htmlVociGiorno(segnate, futuro) {
  return ORDINE_VOCI.map(function (v) {
    if (!segnate[v]) return "";
    return '<span class="cal__voce tipo--' + v + (futuro ? " cal__voce--futura" : "") + '">' +
      "<span>" + esc(I18N.t(VOCI[v].sigla)) + "</span><span>" + oreBrevi(segnate[v]) + "</span></span>";
  }).join("");
}

/* Un giorno. Quelli lavorativi sono bottoni; gli altri sono testo, e
   restano fuori dalla navigazione da tastiera. */
function htmlGiorno(iso, giorno, feste, piano, oggi) {
  const tipo = tipoGiorno(iso, feste, piano.assunzione);
  const corrente = iso === oggi ? ' aria-current="date"' : "";
  const numero = '<span class="cal__num">' + giorno + "</span>";

  if (tipo !== "lavorativo") {
    let nota = "";
    if (tipo === "festa") nota = I18N.t(feste[iso]);
    if (tipo === "fuori") nota = I18N.t({ it: "Prima dell'assunzione", en: "Before your start date" });
    return '<span class="cal__giorno cal__giorno--' + tipo + '"' + corrente +
      (nota ? ' title="' + esc(nota) + '"' : "") + ">" + numero +
      (nota ? '<span class="visually-hidden">' + esc(nota) + "</span>" : "") + "</span>";
  }

  const segnate = piano.giorni[iso] || {};
  const futuro = iso > oggi;

  /* Il nome accessibile dice tutto quello che la casella mostra: la data
     completa e le ore segnate. */
  const descrizione = ORDINE_VOCI.filter(function (v) { return segnate[v]; }).map(function (v) {
    return nomeVoceTesto(v) + " " + oreBrevi(segnate[v]) + " h";
  });
  const etichetta = maiuscola(formatoLungo.format(daIso(iso))) +
    (descrizione.length ? ": " + descrizione.join(", ") : "");

  return '<button type="button" class="cal__giorno"' +
    ' data-giorno="' + iso + '"' + corrente + ' aria-label="' + esc(etichetta) + '">' +
    numero + htmlVociGiorno(segnate, futuro) + "</button>";
}

/* La tabellina sotto ogni mese: le ore usate nel mese e, sotto, le quattro
   righe che la busta paga di quel mese mostrerà. */
function htmlBusta(datiMese, nomeMese) {
  const intestazioni = ORDINE_VOCI.map(function (v) {
    return '<th class="table__num" scope="col">' + nomeVoce(v, true) + "</th>";
  }).join("");

  function riga(nome, valori, classe, eSaldo) {
    return '<tr' + (classe ? ' class="' + classe + '"' : "") + '><th scope="row">' + esc(nome) + "</th>" +
      ORDINE_VOCI.map(function (v) { return cellaOre(valori[v], eSaldo); }).join("") + "</tr>";
  }

  return '<div class="table-wrap"><table class="table table--fit">' +
    '<thead><tr><th scope="col"><span class="visually-hidden">' +
    esc(I18N.t({ it: "Ore", en: "Hours" })) + "</span></th>" + intestazioni + "</tr></thead><tbody>" +
    riga(I18N.t({ it: "Usate nel mese", en: "Used this month" }), datiMese.usate) +
    '<tr class="table__group"><th colspan="4" scope="colgroup">' +
    esc(I18N.t({ it: "Busta paga di " + nomeMese, en: nomeMese + " payslip" })) + "</th></tr>" +
    riga(I18N.t({ it: "Residuo anno prec.", en: "Carried over" }), datiMese.residuo, "", true) +
    riga(I18N.t({ it: "Maturato", en: "Accrued" }), datiMese.maturato) +
    riga(I18N.t({ it: "Goduto", en: "Taken" }), datiMese.goduto) +
    riga(I18N.t({ it: "Saldo", en: "Balance" }), datiMese.saldo, "table__row--total", true) +
    "</tbody></table></div>";
}

function htmlMese(piano, datiMese, mese, feste, oggi) {
  const anno = archivio.anno;
  const nomeMese = formatoMese.format(new Date(anno, mese, 1));

  /* Caselle vuote prima del primo giorno, perché il mese cominci sotto il
     giorno della settimana giusto. getDay() conta da domenica, la griglia
     da lunedì: da qui il +6 modulo 7. */
  const vuoti = (new Date(anno, mese, 1).getDay() + 6) % 7;
  let caselle = "";
  for (let i = 0; i < vuoti; i++) caselle += '<span aria-hidden="true"></span>';
  for (let g = 1; g <= giorniNelMese(anno, mese); g++) {
    caselle += htmlGiorno(isoData(anno, mese, g), g, feste, piano, oggi);
  }

  return '<section class="mese" aria-labelledby="mese-' + mese + '">' +
    '<h2 class="mese__titolo" id="mese-' + mese + '">' + esc(maiuscola(nomeMese)) +
    ' <span class="mese__anno">' + anno + "</span></h2>" +
    '<div class="cal">' + intestazioniSettimana() + caselle + "</div>" +
    htmlBusta(datiMese, nomeMese) +
    "</section>";
}

/* Il calendario si ricostruisce tutto a ogni modifica: sono poco più di
   quattrocento caselle e il browser ci mette un istante. Ricostruire
   sposterebbe però il focus della tastiera fuori dalla pagina: lo si
   rimette sul giorno su cui era. */
function disegnaCalendario(r) {
  const piano = pianoCorrente();
  const feste = festivita(archivio.anno);
  const oggi = oggiIso();

  const attivo = document.activeElement && document.activeElement.dataset
    ? document.activeElement.dataset.giorno : null;

  let html = "";
  for (let m = 0; m < 12; m++) html += htmlMese(piano, r.mesi[m], m, feste, oggi);
  $("mesi").innerHTML = html;

  if (attivo) {
    const bottone = document.querySelector('[data-giorno="' + attivo + '"]');
    if (bottone) bottone.focus();
  }
}

function aggiorna() {
  const r = calcola(pianoPerCalcolo(), oggiIso());
  disegnaRiferimento();
  disegnaSintesi(r);
  disegnaSaldoPennello(r);
  disegnaCalendario(r);
}


/* --- campi ---------------------------------------------------------------- */

/* Riporta nei campi i valori del piano dell'anno aperto: all'avvio e
   quando si cambia anno. */
function riempiCampi() {
  const piano = pianoCorrente();
  $("anno").value = archivio.anno;
  $("ore-giorno").value = formatoCampo.format(piano.oreGiorno);
  $("assunzione").value = piano.assunzione;
  ORDINE_VOCI.forEach(function (v) {
    $("annue-" + v).value = formatoCampo.format(piano.annue[v]);
    $("residui-" + v).value = formatoCampo.format(piano.residui[v]);
  });

  pennello.ore = piano.oreGiorno;
  $("pennello-ore").value = formatoCampo.format(pennello.ore);

  $("anno-calendario").textContent = archivio.anno;
  $("anno-azzera").textContent = archivio.anno;
}

function cambiaAnno() {
  const anno = parseInt($("anno").value, 10);
  if (!(anno >= ANNO_MINIMO && anno <= ANNO_MASSIMO)) {
    $("anno").value = archivio.anno;
    messaggio(I18N.t({
      it: "Scrivi un anno fra il " + ANNO_MINIMO + " e il " + ANNO_MASSIMO + ".",
      en: "Enter a year between " + ANNO_MINIMO + " and " + ANNO_MASSIMO + ".",
    }));
    return;
  }
  if (anno === archivio.anno) return;

  /* Un anno mai aperto prende il contratto da quello che si lascia. */
  const lasciato = pianoCorrente();
  archivio.anno = anno;
  if (!archivio.anni[String(anno)]) archivio.anni[String(anno)] = pianoNuovo(lasciato);
  salva();
  riempiCampi();
  aggiorna();
}


/* --- pennello ------------------------------------------------------------- */

function scegliPennello(voce) {
  pennello.voce = voce;
  document.querySelectorAll("[data-pennello]").forEach(function (b) {
    b.setAttribute("aria-pressed", String(b.dataset.pennello === voce));
  });
}

/* Un clic su un giorno con il pennello in mano.
   - "cancella" svuota il giorno.
   - Una voce con le sue ore le scrive nel giorno; se il giorno ha già
     esattamente quelle ore di quella voce, il clic le toglie: il secondo
     clic disfa il primo.
   - Un giorno non va oltre una giornata intera: se la nuova voce non ci
     sta, le altre del giorno si riducono per farle posto. Ferie 8 più un
     clic di ROL 8 diventa ROL 8; ferie 8 più ROL 4 diventa ferie 4 e
     ROL 4. */
function segnaGiorno(iso) {
  const piano = pianoCorrente();

  if (pennello.voce === "cancella") {
    delete piano.giorni[iso];
    return;
  }

  const oreDaSegnare = Math.min(pennello.ore, piano.oreGiorno);
  if (!(oreDaSegnare > 0)) {
    messaggio(I18N.t({ it: "Scrivi quante ore segnare.", en: "Enter how many hours to mark." }));
    $("pennello-ore").focus();
    return;
  }

  const giorno = Object.assign(zeri(), piano.giorni[iso]);
  const v = pennello.voce;

  if (Math.abs(giorno[v] - oreDaSegnare) < 0.001) {
    giorno[v] = 0;
  } else {
    giorno[v] = oreDaSegnare;
    let eccesso = giorno.ferie + giorno.rol + giorno.exfest - piano.oreGiorno;
    ORDINE_VOCI.forEach(function (altra) {
      if (altra === v || eccesso <= 0) return;
      const tolte = Math.min(giorno[altra], eccesso);
      giorno[altra] -= tolte;
      eccesso -= tolte;
    });
  }

  /* In archivio va solo quello che c'è: niente voci a zero, niente giorni
     vuoti. */
  const ore = {};
  ORDINE_VOCI.forEach(function (x) { if (giorno[x] > 0.001) ore[x] = giorno[x]; });
  if (Object.keys(ore).length) piano.giorni[iso] = ore;
  else delete piano.giorni[iso];
}


/* --- messaggi ------------------------------------------------------------- */

let attesaMessaggio = null;
function messaggio(testo) {
  const nodo = $("toast");
  nodo.textContent = testo;
  nodo.classList.add("is-on");
  clearTimeout(attesaMessaggio);
  attesaMessaggio = setTimeout(function () { nodo.classList.remove("is-on"); }, 2500);
}


/* --- eventi ---------------------------------------------------------------

   Un solo ascoltatore per tipo di evento, sul documento: le caselle dei
   giorni si ricostruiscono a ogni modifica, e così non c'è niente da
   riagganciare. */

document.addEventListener("input", function (e) {
  const t = e.target;

  if (t.id === "pennello-ore") {
    pennello.ore = num(t.value);
    return;
  }

  const campo = t.dataset ? t.dataset.campo : null;
  if (!campo) return;

  const piano = pianoCorrente();
  const parti = campo.split(".");

  if (campo === "oreGiorno") {
    /* Una giornata di zero ore renderebbe impossibile segnare qualsiasi
       cosa: finché il campo non ha un numero sensato, resta il valore di
       prima. */
    if (!(num(t.value) > 0)) return;
    piano.oreGiorno = num(t.value);
    pennello.ore = piano.oreGiorno;
    $("pennello-ore").value = formatoCampo.format(pennello.ore);
  } else if (campo === "assunzione") {
    piano.assunzione = t.value;    /* "" se il campo è vuoto */
  } else if (parti[0] === "annue" || parti[0] === "residui") {
    piano[parti[0]][parti[1]] = num(t.value);
  } else {
    return;
  }

  salva();
  aggiorna();
});

/* L'anno si cambia a campo confermato (Invio, freccine o uscita dal campo),
   non a ogni tasto: scrivendo "2027" si passerebbe per gli anni 2, 20 e
   202. */
document.addEventListener("change", function (e) {
  if (e.target.id === "anno") cambiaAnno();
});

document.addEventListener("click", function (e) {
  const giorno = e.target.closest("[data-giorno]");
  if (giorno) {
    segnaGiorno(giorno.dataset.giorno);
    salva();
    aggiorna();
    return;
  }

  const voce = e.target.closest("[data-pennello]");
  if (voce) {
    scegliPennello(voce.dataset.pennello);
    return;
  }

  const bottone = e.target.closest("[data-azione]");
  if (!bottone) return;

  if (bottone.dataset.azione === "stampa") {
    window.print();

  } else if (bottone.dataset.azione === "azzera") {
    const piano = pianoCorrente();
    const quanti = Object.keys(piano.giorni).length;
    if (!quanti) {
      messaggio(I18N.t({
        it: "Nel " + archivio.anno + " non ci sono ore segnate.",
        en: "There are no hours marked in " + archivio.anno + ".",
      }));
      return;
    }
    if (!confirm(I18N.t({
      it: "Cancellare le ore segnate in " + quanti + (quanti === 1 ? " giorno" : " giorni") + " del " + archivio.anno + "? I dati di partenza restano.",
      en: "Delete the hours marked on " + quanti + (quanti === 1 ? " day" : " days") + " of " + archivio.anno + "? The starting data stays.",
    }))) return;

    piano.giorni = {};
    salva();
    aggiorna();
    messaggio(I18N.t({ it: "Ore cancellate.", en: "Hours deleted." }));
  }
});


/* --- avvio ---------------------------------------------------------------- */

/* Chi torna ha già compilato i dati di partenza: il pannello parte chiuso
   e il calendario sale. Alla prima visita parte aperto. */
$("pannello-dati").open = !eraSalvato;

riempiCampi();
scegliPennello(pennello.voce);
aggiorna();
