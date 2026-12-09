// Report a color, not an expected answer. The same observation is interpreted
// the same way for every food; the room keeps its existing three result codes.
export const BENEDICT_COLORS=Object.freeze([
 {id:'blue',label:'נשאר כחול',paint:['#67c9ee','#278bc5','#116696'],result:'no'},
 {id:'green',label:'הפך לירוק',paint:['#b7d978','#679c39','#3b672d'],result:'yes'},
 {id:'yellow',label:'הפך לצהוב',paint:['#fff187','#edc536','#b9891a'],result:'yes'},
 {id:'orange',label:'הפך לכתום',paint:['#ffc278','#e58130','#ae481e'],result:'yes'},
 {id:'brick',label:'משקע חום־אדמדם',paint:['#e59778','#b84e34','#793321'],result:'yes'},
 {id:'unclear',label:'לא ברור / צבע אחר',paint:null,result:'unclear'}
]);
const BY_COLOR=new Map(BENEDICT_COLORS.map(c=>[c.id,c.result]));
export function benedictResult(color){return BY_COLOR.get(color)||'';}
export const BENEDICT_FEEDBACK=Object.freeze({
 yes:['כל הכבוד! זיהיתם סוכרים בבדיקת בנדיקט.','שינוי הצבע או המשקע האופייני מעידים על נוכחות סוכרים שהבדיקה יכולה לזהות.'],
 no:['לא זוהו סוכרים בבדיקה.','התמיסה נשארה כחולה. זה לא אומר שאין במזון סוכר.'],
 unclear:['אי אפשר להסיק מסקנה עדיין.','בקשו מהמדריך לעזור בזיהוי הצבע. אם עדיין לא ברור, שמרו ״לא ברור״.']
});
