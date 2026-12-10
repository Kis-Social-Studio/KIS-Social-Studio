import {getStudio} from './master360.mjs';
export function validateFeedback(input) {
  if (!input || typeof input !== 'object') throw new Error('invalid_feedback');
  const {studio,app,rating,comment='',category='review'}=input;
  const config=getStudio(studio);
  if (app!==null && !config.apps.includes(app)) throw new Error('invalid_app');
  if (!['review','bug','suggestion'].includes(category)) throw new Error('invalid_category');
  if (!Number.isInteger(rating)||rating<1||rating>5) throw new Error('invalid_rating');
  if(typeof comment!=='string'||comment.length>2000) throw new Error('invalid_comment');
  return {studio,app,rating,comment:comment.trim(),category};
}
export function reviewOptions(platform) {
  return platform==='ios'?['internal','app-store']:platform==='android'?['internal','google-play']:['internal'];
}
