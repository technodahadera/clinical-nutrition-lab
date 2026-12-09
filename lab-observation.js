import {BENEDICT_COLORS,BENEDICT_FEEDBACK} from './benedict.js?v=3';
const choice=(id,label,result,paint,shape)=>({id,label,result,paint,shape});
const unclear=choice('unclear','לא ברור / מראה אחר','unclear');
export const OBSERVATIONS={
 sugar:{hint:'בחרו את הצבע שראיתם אחרי החימום, בכל מבחנה בנפרד.',choices:BENEDICT_COLORS,feedback:BENEDICT_FEEDBACK},
 fat:{hint:'רק כשהנייר יבש: סמנו אם נשאר כתם שקוף למחצה בכל אזור.', choices:[
  choice('translucent','נשאר כתם שקוף למחצה','yes',['#fff8dd','#edc776','#bd9451'],'paper'),
  choice('plain','לא נשאר כתם שקוף','no',['#fffdf7','#fffdf7','#eee1c7'],'paper'),unclear
 ],feedback:{
  yes:['כל הכבוד! זיהיתם שומנים.','כתם שקוף למחצה שנשאר אחרי הייבוש מעיד על שומן.'],
  no:['לא זוהו שומנים בבדיקה.','לא נשאר כתם שקוף אחרי הייבוש.'],
  unclear:['אי אפשר להסיק מסקנה עדיין.','אם הנייר לח, חזרו אליו אחרי שיתייבש.']
 }},
 protein:{hint:'סמנו את צבע התמיסה בכל מבחנה אחרי הערבוב.', choices:[
  choice('violet','הופיע סגול','yes',['#b995de','#7952a7','#513372'],'tube'),
  choice('blue','נשאר כחול','no',['#9cd3f5','#4f8bc5','#245987'],'tube'),unclear
 ],feedback:{
  yes:['כל הכבוד! זיהיתם חלבונים.','הופעת צבע סגול היא תוצאה אופיינית לבדיקת ביורט חיובית.'],
  no:['לא זוהו חלבונים בבדיקה.','התמיסה נשארה כחולה ולא הופיע סגול.'],
  unclear:['אי אפשר להסיק מסקנה עדיין.','אם צבע המזון מסתיר את התוצאה, בקשו מהמדריך לעזור.']
 }},
 starch:{hint:'סמנו את הצבע שהתקבל בכל צלחת אחרי הוספת לוגול.', choices:[
  choice('dark','כחול כהה עד שחור','yes',['#55537f','#272941','#141521'],'dish'),
  choice('amber','נשאר חום־כתום','no',['#f7c172','#b57232','#754421'],'dish'),unclear
 ],feedback:{
  yes:['כל הכבוד! זיהיתם עמילן.','לוגול משנה את צבעו לכחול כהה עד שחור בנוכחות עמילן.'],
  no:['לא זוהה עמילן בבדיקה.','נשאר הצבע החום־כתום של הלוגול.'],
  unclear:['אי אפשר להסיק מסקנה עדיין.','אם צבע המזון מסתיר את התוצאה, בקשו מהמדריך לעזור.']
 }}
};
export function observedResult(test,value){
 return Object.hasOwn(OBSERVATIONS,test)?OBSERVATIONS[test].choices.find(c=>c.id===value)?.result||'':'';
}

export function hypothesisStatus(guess,result){
 if(!['yes','no','unclear'].includes(guess)||!['yes','no','unclear'].includes(result))return '';
 if(result==='unclear')return 'inconclusive';
 if(guess==='unclear')return 'noPrediction';
 return guess===result?'matched':'different';
}
