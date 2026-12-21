import special from './special.mjs';
import course from './course.mjs';
import teacher from './teacher.mjs';
import calendar from './calendar.mjs';
import plan from './plan.mjs';
import study from './study.mjs';
import notice from './notice.mjs';
import event from './event.mjs';
import question from './question.mjs';
import courses from './courses.mjs';
import learning from './learning.mjs';
import community from './community.mjs';
import original from './original.mjs';

export const categories = {
    special: '특강·모집',
    course: '강좌 소개',
    teacher: '강사 소개',
    calendar: '시간표·일정',
    plan: '학습 계획',
    study: '학습 자료',
    notice: '학원 소식',
    event: '설명회·행사',
    question: '질문·상담',
};

// 첫 화면부터 각 용도를 비교할 수 있게 묶음별로 한 장씩 배치한다.
const sets = [
    courses,
    community,
    learning,
    special,
    notice,
    teacher,
    course,
    event,
    calendar,
    plan,
    study,
    question,
];
const longest = Math.max(...sets.map((set) => set.length));
export const templates = [];
for (let i = 0; i < longest; i++) {
    for (const set of sets) if (set[i]) templates.push(set[i]);
}
templates.push(...original);
