import {GUESS} from './data.js';
export const INSTRUCTION={
  "fat": [
    "סמנו על הנייר ארבעה אזורים: מים, שמן, מזון א׳ ומזון ב׳.",
    "טפטפו מים באזור ״מים״.",
    "טפטפו שמן באזור ״שמן״.",
    "מרחו כל דגימה באזור שלה. השתמשו בכלי נפרד לכל מזון.",
    "הסירו את עודפי המזון והניחו לנייר להתייבש.",
    "השאירו את הנייר לייבוש ועברו לבדיקה אחרת.",
    "כשהנייר יבש, הרימו אותו מול האור והשוו את הכתמים לביקורות.",
    "הזינו תוצאה לכל מזון."
  ],
  "protein": [
    "העבירו כל דגימה למבחנה נפרדת ומסומנת.",
    "הוסיפו ביורט A ו־B לכל מבחנה לפי פרוטוקול המעבדה.",
    "ערבבו בעדינות לפי ההנחיה של המדריך.",
    "השוו את צבע הדגימות לצבע הביקורות.",
    "הזינו תוצאה לכל מזון."
  ],
  "starch": [
    "הניחו כל דגימה בצלחת פטרי נפרדת ומסומנת.",
    "הוסיפו לוגול לכל דגימה לפי פרוטוקול המעבדה.",
    "התבוננו בצבע בכל אחת מהצלחות.",
    "השוו את צבע הדגימות לצבע הביקורות.",
    "הזינו תוצאה לכל מזון."
  ],
  "sugar": [
    "חתכו מעט מכל מזון מוצק לחתיכות קטנות.",
    "הכניסו מעט מכל דגימה למבחנה המסומנת שלה.",
    "טפטפו 20 טיפות בנדיקט לכל מבחנה.",
    "המדריך יכניס את המבחנות לכוס עם מים חמים על פלטה חשמלית.",
    "סמנו את הצבע שראיתם בכל מבחנה."
  ]
};
export const COLOR_HINT={
  "fat": [
    "כתם שקוף שנשאר אחרי הייבוש.",
    "לא נשאר כתם שקוף.",
    "הנייר לח או שלא רואים הבדל ברור."
  ],
  "protein": [
    "הופיע צבע סגול אופייני.",
    "לא הופיע צבע סגול לעומת הביקורת השלילית.",
    "אי אפשר להשוות את הצבע בבירור."
  ],
  "starch": [
    "כחול כהה עד שחור.",
    "נשאר חום־כתום.",
    "אי אפשר להבחין בין הצבעים בבירור."
  ],
  "sugar": [
    "ירוק, צהוב, כתום או משקע אדמדם.",
    "התמיסה נשארה כחולה.",
    "אי אפשר לפענח את הצבע או המשקע."
  ]
};
export function migrateSugarFlow(d){
 if(d.sugarFlowVersion===2)return;
 if(d.flow==='legend'||d.flow==='perform'&&d.step>=4){d.flow='report';d.step=3;}
 else if(d.flow==='perform'){d.step=({0:0,1:2,2:3,3:3})[d.step]??0;}
 d.sugarFlowVersion=2;
}
export function workState(d,t) {
 const step=Math.max(0,Math.min(t.steps.length-2,Number.isInteger(d.step)?d.step:0));
 const guessing=d.guesses?.length===2&&d.guesses.every(x=>typeof x==="string"&&Object.hasOwn(GUESS,x));
 if(!guessing)return {phase:d.flow==='guess'?'guess':'intro',step:0};
 if(t.id==='sugar'&&d.flow==='legend')return {phase:'report',step};
 if(['intro','guess','prep','perform','legend','report'].includes(d.flow))return {phase:d.flow,step};
 if(d.saved||d.pending||d.stage===2)return {phase:'report',step};
 if(d.drying)return {phase:'perform',step:Math.min(6,t.steps.length-2)};
 if(d.stage===1)return {phase:step?'perform':'prep',step};
 return {phase:'guess',step:0};
}
export function afterWorkStep(test,step){
 if(test.id==='fat'&&step===5)return 'pause';
 return step>=test.steps.length-2?(test.id==='sugar'?'report':'legend'):'perform';
}
