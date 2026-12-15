"use strict";
/* Regeln für die Vorschläge im Wandkalender (Seiten-Editor).
   Jede Regel gibt einem Foto Pluspunkte oder Minuspunkte für einen Rahmen; das Foto mit den meisten Punkten wird
   vorgeschlagen. Die Grundpunkte kommen aus der empfohlenen Reihenfolge (rankScore in wall.js).
   Hier stehen die Regeln und ihre Standardwerte. Im Seiten-Editor (Knopf „Regeln“) kann man jede Regel ein- und
   ausschalten und ihr Gewicht ändern; das speichert der Browser, und „Standard“ holt die Werte von hier zurück.
   Rollen (Kind, Elternteil) vergibt man im Personen-Dialog; auch sie bleiben im Browser. Hier stehen nie Namen.

   Felder: id (fest, darunter speichert der Browser), text [deutsch, englisch], gewicht (Punkte, Standard),
   max (Ende des Reglers), an (Standard ein/aus), rolle (für Personenregeln), minuten (für die Szenen-Regel),
   hart (statt Punkten: Fotos, die die Regel verletzen, stehen hinter allen anderen). */
const RULES = [
  {id: "kinder_seite", rolle: "kind", gewicht: 1, max: 3, an: true,
    text: ["Kinder gleich oft auf einer Seite", "Children equally often on a page"],
    info: ["Pluspunkte für Kinder, die auf dieser Seite noch seltener zu sehen sind als die anderen Kinder, Minuspunkte für Kinder, die schon öfter drauf sind.", "Points for children who are on this page less often than the other children, minus points for those already on it more often."]},
  {id: "eltern_kalender", rolle: "eltern", gewicht: 0.5, max: 3, an: true,
    text: ["Eltern ungefähr gleich oft im ganzen Kalender", "Parents about equally often in the whole calendar"],
    info: ["Zählt die gelegten Fotos aller Seiten. Pluspunkte für einen Elternteil, der bisher seltener vorkommt.", "Counts the placed photos on all pages. Points for a parent who appears less often so far."]},
  {id: "eine_szene", minuten: 30, gewicht: 3, max: 5, an: true,
    text: ["Nicht dieselbe Szene zweimal auf einer Seite", "Not the same scene twice on a page"],
    info: ["Minuspunkte, wenn auf der Seite schon ein Foto aus derselben Serie liegt oder eines, das höchstens so viele Minuten davor oder danach entstand.", "Minus points if the page already has a photo from the same series, or one taken within this many minutes."]},
  {id: "nachbarmonat", gewicht: 0.7, max: 3, an: true,
    text: ["Fotos aus dem Monat der Seite zuerst", "Photos from the page's month first"],
    info: ["Minuspunkte für Fotos aus dem Monat davor oder danach.", "Minus points for photos from the month before or after."]},
  {id: "form", gewicht: 0.6, max: 3, an: true,
    text: ["Hochformat in hohe Rahmen, Querformat in breite", "Portrait photos in tall frames, landscape in wide ones"],
    info: ["Pluspunkte, wenn die Form des Fotos zum Rahmen passt.", "Points when the photo's shape fits the frame."]},
  {id: "druck", gewicht: 1, max: 3, an: true,
    text: ["Genug Auflösung für den Druck", "Enough resolution for print"],
    info: ["Minuspunkte, wenn das Foto in diesem Rahmen unter 120 dpi kommt.", "Minus points if the photo gets less than 120 dpi in this frame."]},
  {id: "gesichter", hart: true, an: true,
    text: ["Alle Gesichter passen in den Rahmen", "All faces fit the frame"],
    info: ["Fotos, deren Gesichter nicht alle in den Ausschnitt passen, stehen hinter allen anderen.", "Photos whose faces don't all fit the crop come after all others."]},
];
const ROLES = [["kind", ["Kind", "Child"]], ["eltern", ["Elternteil", "Parent"]]];
