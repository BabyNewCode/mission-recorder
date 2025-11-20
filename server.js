const express = require("express");
const cors = require("cors");

const app = express();
const port = 3001;

// Autoriser ton front React
app.use(
  cors({
    origin: "http://localhost:3000",
  })
);

// Pour lire le JSON envoyé par le front
app.use(express.json());

app.get("/", (req, res) => {
  res.send("API mission OK");
});

// Route qui reçoit le texte et renvoie une fiche mission
app.post("/api/mission", (req, res) => {
  const { text } = req.body;

  if (!text || !text.trim()) {
    return res
      .status(400)
      .json({ error: "Aucun texte fourni pour générer la mission." });
  }

  console.log("Texte reçu pour mission :", text);

  const mission = buildMissionFromText(text);

  res.json({ mission });
});

function extractDeadline(text) {
  const lower = text.toLowerCase();

  // 1) Formats explicites: "avant juin 2025", "fin avril", "pour janvier", etc.
  const explicitDate = lower.match(
    /(avant|pour|fin|début|d'ici)\s+(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|\d{4})/
  );
  if (explicitDate && explicitDate[0]) {
    return explicitDate[0];
function cleanTranscription(text) {
  if (!text) return "";
  // enlève hésitations courantes et répétitions simples
  const fillers = ["euh", "heu", "bon", "donc", "ben", "voilà", "ok", "hum"];
  let cleaned = text
    // normaliser espaces
    .replace(/\s+/g, " ")
    .trim();

  // supprimer marqueurs oraux entre parenthèses ou crochets
  cleaned = cleaned.replace(/[\[\(].*?[\]\)]/g, "");

  // retirer hésitations isolées
  fillers.forEach((f) => {
    const re = new RegExp(`\\b${f}\\b`, "gi");
    cleaned = cleaned.replace(re, "");
  });

  // enlever répétitions de mots adjacents (ex: "faire faire" -> "faire")
  cleaned = cleaned.replace(/\b(\w+)(\s+\1\b)+/gi, "$1");

  // nettoyer espaces restants
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  // Corriger ponctuation multiple
  cleaned = cleaned.replace(/\.{2,}/g, ".").replace(/\s+,/g, ",");

  // Capitaliser première lettre
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);

  return cleaned;
}

function buildMissionFromText(text) {
  const original = text || "";
  const cleaned = cleanTranscription(original);
  const lower = cleaned.toLowerCase();

  // extractions existantes
  const deadline = extractDeadline(cleaned);

  const budgetMatch = lower.match(
    /(budget|environ|près de|aux alentours de|entre)\s*([0-9\s.,]+(?:k|k€|€|euros)?)/i
  );

  const isRefonte = lower.includes("refonte") || lower.includes("refondre");
  const isBackoffice = lower.includes("backoffice") || lower.includes("back-office");
  const wantsDashboard = lower.includes("tableau de bord") || lower.includes("dashboard") || lower.includes("reporting");
  const wantsAuth = lower.includes("auth") || lower.includes("login") || lower.includes("sécurité") || lower.includes("authentification");

  // Collecter tous les points importants (mots-clés et phrases courtes détectées)
  const points = [];
  // ajouter phrases clés complètes si elles existent (extraction naïve)
  // découper en phrases simples
  const sentences = cleaned.split(/[\.\?\!]\s*/).map(s => s.trim()).filter(Boolean);
  sentences.forEach(s => {
    // ne pas inventer : ne garder que si contient info utile
    const sl = s.toLowerCase();
    if (sl.includes("budget") || sl.match(/\d+\s*(€|euros|k€|k)/) || sl.includes("deadline") || sl.includes("pour") || sl.includes("avant") || sl.includes("d'ici") || sl.includes("refonte") || sl.includes("backoffice") || sl.includes("tableau de bord") || sl.includes("auth") || sl.includes("connexion")) {
      points.push(s);
    }
  });

  // Compléter par points basés sur mots-clés
  if (isRefonte) points.push("Refonte mentionnée (reprise d'un existant).");
  if (isBackoffice) points.push("Backoffice / espace interne évoqué.");
  if (wantsDashboard) points.push("Besoin de tableau de bord / reporting.");
  if (wantsAuth) points.push("Besoin d'authentification / gestion des accès.");
  if (deadline) points.push(`Échéance repérée : ${deadline}`);
  if (budgetMatch && budgetMatch[2]) points.push(`Montant/estimation mentionné : ${budgetMatch[2].trim()}`);

  // Construire les sections de la fiche mission
  const fiche = {
    title: "Fiche mission — synthèse de la transcription",
    objectif: null, // phrase concise reformulée
    keyPoints: [], // bullets
    details: {
      deadline: deadline || null,
      budget: budgetMatch && budgetMatch[2] ? budgetMatch[2].trim() : null,
      projectType: (isRefonte ? "refonte" : "") + (isBackoffice ? (isRefonte ? ", backoffice" : "backoffice") : "") || null,
      features: [],
    },
    reformulation: cleaned,
    recommandations: [],
    summary: null,
    extracted: {
      deadline,
      budget: budgetMatch ? (budgetMatch[2] ? budgetMatch[2].trim() : null) : null,
      projectType: (isRefonte || isBackoffice) ? ((isRefonte?"refonte":"") + (isRefonte && isBackoffice?", ":"") + (isBackoffice?"backoffice":"")) : null
    }
  };

  // objective: tenter de former une phrase concise à partir des points / premières phrases
  if (points.length) {
    fiche.objectif = points[0].endsWith('.') ? points[0] : points[0] + '.';
  } else if (sentences.length) {
    fiche.objectif = sentences[0].endsWith('.') ? sentences[0] : sentences[0] + '.';
  } else {
    fiche.objectif = "Objectif à préciser avec le client.";
  }

  // keyPoints: garder les points trouvés sans inventer
  fiche.keyPoints = points.map(p => p.endsWith('.') ? p : p + '.');

  // details.features
  if (wantsDashboard) fiche.details.features.push('Tableau de bord / reporting');
  if (wantsAuth) fiche.details.features.push('Authentification / gestion des accès');

  // recommandations: éléments à clarifier (règle 1: ne rien inventer)
  if (!fiche.details.deadline) fiche.recommandations.push('Clarifier la deadline (date ou délai précis).');
  if (!fiche.details.budget) fiche.recommandations.push('Demander une fourchette budgétaire ou un montant estimé.');
  if (!fiche.details.projectType) fiche.recommandations.push('Préciser le type de projet (refonte, nouvelle fonctionnalité, backoffice, etc.).');

  // résumé final (concise mais complet)
  const summaryParts = [];
  if (fiche.extracted.projectType) summaryParts.push(`Type: ${fiche.extracted.projectType}`);
  if (fiche.details.features.length) summaryParts.push(`Fonctionnalités: ${fiche.details.features.join(', ')}`);
  if (fiche.details.deadline) summaryParts.push(`Échéance: ${fiche.details.deadline}`);
  if (fiche.details.budget) summaryParts.push(`Budget: ${fiche.details.budget}`);

  fiche.summary = summaryParts.length ? summaryParts.join(' • ') : 'Informations clés incomplètes — cf. recommandations.';

  return fiche;
}

app.listen(port, () => {
  console.log(`Serveur API mission à l'écoute sur http://localhost:${port}`);
});
      }

    };


