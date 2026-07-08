import type { Part, TemplatePlan, WorkoutPlan } from './types';

export const SUPABASE_URL = 'https://owqhouyafggdzgcqwlji.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_QgsSE7ZoIfcaPsJLlkfS5w_tGvRz_I6';
export const USER_ID = '87553652@qq.com';
export const UI_STATE_KEY = 'fitness-plan-ui-state';
export const MAX_TARGET_SETS = 50;
export const MAX_REPS = 300;
export const MAX_WEIGHT = 999;

export const PARTS: Part[] = ['chest', 'shoulder', 'legs', 'back', 'abs'];
export const LABELS: Record<Part, string> = {
  chest: '胸',
  shoulder: '肩',
  legs: '腿',
  back: '背',
  abs: '腹'
};

export const COLOR_FALLBACKS: Record<Part | 'stats', string> = {
  chest: '#16a34a',
  shoulder: '#65a30d',
  legs: '#10b981',
  back: '#059669',
  abs: '#0d9488',
  stats: '#22c55e'
};

export function emptyWorkoutPlan(): WorkoutPlan {
  return { chest: [], shoulder: [], legs: [], back: [], abs: [] };
}

export const DEFAULT_TEMPLATES: TemplatePlan = {
  chest: [
    { name: '杠铃卧推', sets: 4, reps: 10, weight: 60 },
    { name: '上斜哑铃卧推', sets: 4, reps: 10, weight: 20 },
    { name: '下斜杠铃卧推', sets: 4, reps: 10, weight: 50 },
    { name: '蝴蝶机夹胸', sets: 4, reps: 12, weight: 30 },
    { name: '绳索夹胸', sets: 4, reps: 15, weight: 15 },
    { name: '哑铃飞鸟', sets: 4, reps: 12, weight: 15 },
    { name: '俯卧撑', sets: 4, reps: 15, weight: 0 },
    { name: '双杠臂屈伸', sets: 4, reps: 10, weight: 0 }
  ],
  shoulder: [
    { name: '杠铃推举', sets: 4, reps: 10, weight: 40 },
    { name: '坐姿哑铃推举', sets: 4, reps: 10, weight: 15 },
    { name: '哑铃侧平举', sets: 4, reps: 15, weight: 10 },
    { name: '单臂绳索侧平举', sets: 4, reps: 15, weight: 10 },
    { name: '哑铃前平举', sets: 4, reps: 12, weight: 10 },
    { name: '蝴蝶机反向飞鸟', sets: 4, reps: 12, weight: 20 },
    { name: '哑铃俯身飞鸟', sets: 4, reps: 12, weight: 10 },
    { name: '面拉 (Face Pull)', sets: 4, reps: 15, weight: 20 }
  ],
  legs: [
    { name: '杠铃深蹲', sets: 5, reps: 8, weight: 80 },
    { name: '倒蹬 (Leg Press)', sets: 4, reps: 10, weight: 120 },
    { name: '哑铃箭步蹲', sets: 4, reps: 12, weight: 15 },
    { name: '保加利亚分腿蹲', sets: 4, reps: 10, weight: 15 },
    { name: '罗马尼亚硬拉', sets: 4, reps: 10, weight: 60 },
    { name: '哈克深蹲', sets: 4, reps: 10, weight: 80 },
    { name: '坐姿腿屈伸', sets: 4, reps: 15, weight: 40 },
    { name: '俯卧腿弯举', sets: 4, reps: 15, weight: 35 },
    { name: '站姿提踵', sets: 4, reps: 20, weight: 40 }
  ],
  back: [
    { name: '引体向上', sets: 4, reps: 10, weight: 0 },
    { name: '高位下拉', sets: 4, reps: 12, weight: 40 },
    { name: '杠铃划船', sets: 4, reps: 10, weight: 50 },
    { name: '单臂哑铃划船', sets: 4, reps: 10, weight: 25 },
    { name: '坐姿绳索划船', sets: 4, reps: 12, weight: 45 },
    { name: '直臂下拉', sets: 4, reps: 15, weight: 20 },
    { name: 'T杠划船', sets: 4, reps: 10, weight: 40 },
    { name: '传统硬拉', sets: 5, reps: 5, weight: 100 },
    { name: '山羊挺身', sets: 4, reps: 15, weight: 10 }
  ],
  abs: [
    { name: '卷腹', sets: 4, reps: 20, weight: 0 },
    { name: '悬垂举腿', sets: 4, reps: 15, weight: 0 },
    { name: '俄罗斯转体', sets: 4, reps: 20, weight: 10 },
    { name: '平板支撑', sets: 4, reps: 60, weight: 0 },
    { name: '仰卧交替抬腿', sets: 4, reps: 20, weight: 0 },
    { name: '器械卷腹', sets: 4, reps: 15, weight: 30 },
    { name: '健腹轮', sets: 4, reps: 10, weight: 0 }
  ]
};
