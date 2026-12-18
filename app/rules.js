"use strict";
/* Regeln für die Vorschläge im Wandkalender (Seiten-Editor).
   Jede Regel gibt einem Foto Pluspunkte oder Minuspunkte für einen Rahmen; das Foto mit den meisten Punkten wird
   vorgeschlagen. Die Grundpunkte kommen aus der empfohlenen Reihenfolge (rankScore in wall.js).
   Hier stehen die Regeln und ihre Standardwerte. Im Seiten-Editor (Knopf „Regeln“) kann man jede Regel ein- und
   ausschalten und ihr Gewicht ändern; das speichert der Browser, und „Standard“ holt die Werte von hier zurück.
   Rollen (Kind, Elternteil) vergibt man im Personen-Dialog; auch sie bleiben im Browser. Hier stehen nie Namen.

   Felder: id (fest, darunter speichert der Browser), text [deutsch, englisch], gewicht (Punkte, Standard),
   max (Ende des Reglers), an (Standard ein/aus), rolle (für Personenregeln), minuten (für die Szenen-Regel),
   hart (statt Punkten: Fotos, die die Regel verletzen, stehen hinter allen anderen),
   warum [[Grund bei Pluspunkten deutsch, englisch], [Grund bei Minuspunkten deutsch, englisch]] für den Tooltip. */
const RULES = [
  {id: "kinder_seite", rolle: "kind", gewicht: 1, max: 3, an: true,
    warum: [["Kind ist auf der Seite seltener als die anderen", "child is on the page less often than the others"], ["Kind ist auf der Seite schon öfter als die anderen", "child is already on the page more often than the others"]],
    text: ["Kinder gleich oft auf einer Seite", "Children equally often on a page"],
    info: ["Pluspunkte für Kinder, die auf dieser Seite noch seltener zu sehen sind als die anderen Kinder, Minuspunkte für Kinder, die schon öfter drauf sind.", "Plus points for children who are on this page less often than the other children, minus points for those already on it more often."]},
  {id: "eltern_kalender", rolle: "eltern", gewicht: 0.5, max: 3, an: true,
    warum: [["Elternteil kommt im Kalender bisher seltener vor", "parent appears less often in the calendar so far"], ["Elternteil kommt im Kalender schon öfter vor", "parent already appears more often in the calendar"]],
    text: ["Eltern ungefähr gleich oft im ganzen Kalender", "Parents about equally often in the whole calendar"],
    info: ["Zählt die gelegten Fotos aller Seiten. Pluspunkte für einen Elternteil, der bisher seltener vorkommt.", "Counts the placed photos on all pages. Plus points for a parent who appears less often so far."]},
  {id: "eine_szene", minuten: 30, gewicht: 3, max: 5, an: true,
    warum: [["", ""], ["dieselbe Szene ist schon auf der Seite", "the same scene is already on the page"]],
    text: ["Nicht dieselbe Szene zweimal auf einer Seite", "Not the same scene twice on a page"],
    info: ["Minuspunkte, wenn auf der Seite schon ein Foto aus derselben Serie liegt oder eines, das höchstens so viele Minuten davor oder danach entstand.", "Minus points if the page already has a photo from the same series, or one taken within this many minutes."]},
  {id: "nachbarmonat", gewicht: 0.7, max: 3, an: true,
    warum: [["", ""], ["aus dem Monat davor oder danach", "from the month before or after"]],
    text: ["Fotos aus dem Monat der Seite zuerst", "Photos from the page's month first"],
    info: ["Minuspunkte für Fotos aus dem Monat davor oder danach.", "Minus points for photos from the month before or after."]},
  {id: "form", gewicht: 0.6, max: 3, an: true,
    warum: [["Form passt zum Rahmen", "shape fits the frame"], ["", ""]],
    text: ["Hochformat in hohe Rahmen, Querformat in breite", "Portrait photos in tall frames, landscape in wide ones"],
    info: ["Pluspunkte, wenn die Form des Fotos zum Rahmen passt.", "Plus points when the photo's shape fits the frame."]},
  {id: "druck", gewicht: 1, max: 3, an: true,
    warum: [["", ""], ["zu wenig Auflösung für den Druck", "too little resolution for print"]],
    text: ["Genug Auflösung für den Druck", "Enough resolution for print"],
    info: ["Minuspunkte, wenn das Foto in diesem Rahmen unter 120 dpi kommt.", "Minus points if the photo gets less than 120 dpi in this frame."]},
  {id: "layouts", hart: true, an: true,
    warum: [["", ""], ["", ""]],
    text: ["Leere Seiten: Layout nie gleich wie die Seite davor oder danach", "Empty pages: never the same layout as the page before or after"],
    info: ["Leere Seiten bekommen von selbst ein Layout, das zu den Hoch- und Querformaten ihres Monats passt und sich von den Nachbarseiten unterscheidet. Ein Layout, das du selbst wählst, bleibt.", "Empty pages get a layout by themselves that fits the portrait and landscape photos of their month and differs from the pages next to them. A layout you choose yourself stays."]},
  {id: "ohne_stern", hart: true, an: true,
    warum: [["", ""], ["", ""]],
    text: ["Gut bewertete Fotos ohne Stern unter den Sternen zeigen", "Show well-rated photos without a star below the starred ones"],
    info: ["Wenn die Vorauswahl für einen Monat dünn ist: bis zu 12 scharfe Fotos mit Gesichtern ohne Stern, immer nach allen Fotos mit Stern und mit „☆ ohne Stern“ gekennzeichnet. Ein leerer Rahmen bekommt eines davon nur, wenn kein Foto mit Stern mehr frei ist.", "When the shortlist of a month is thin: up to 12 sharp photos with faces and without a star, always after all starred photos and marked “☆ no star”. An empty frame gets one only when no starred photo is left."]},
  {id: "gesichter", hart: true, an: true,
    warum: [["", ""], ["ganz hinten: nicht alle Gesichter passen in den Rahmen", "last: not all faces fit the frame"]],
    text: ["Alle Gesichter passen in den Rahmen", "All faces fit the frame"],
    info: ["Fotos, deren Gesichter nicht alle in den Ausschnitt passen, stehen hinter allen anderen.", "Photos whose faces don't all fit the crop come after all others."]},
];
const ROLES = [["kind", ["Kind", "Child"]], ["eltern", ["Elternteil", "Parent"]]];
