import '@lwc/synthetic-shadow';
import { createElement } from 'lwc';
import ApplicationBoard from 'c/applicationBoard';
import CareerDashboard from 'c/careerDashboard';
import InterviewPrep from 'c/interviewPrep';
import { INTERVIEW_ID } from './platform/server.js';
import { TOAST } from './platform/toast.js';

const VIEWS = {
    '#dashboard': () => createElement('c-career-dashboard', { is: CareerDashboard }),
    '#board': () => createElement('c-application-board', { is: ApplicationBoard }),
    '#prep': () => {
        const element = createElement('c-interview-prep', { is: InterviewPrep });
        element.recordId = INTERVIEW_ID;
        return element;
    }
};
const TOAST_MILLISECONDS = 4000;

function show() {
    const hash = VIEWS[location.hash] ? location.hash : '#dashboard';
    document.querySelector('#view').replaceChildren(VIEWS[hash]());
    for (const link of document.querySelectorAll('.preview-bar a')) {
        link.toggleAttribute('aria-current', link.hash === hash);
    }
}

let toastTimer;
document.addEventListener(TOAST, ({ detail }) => {
    const toast = document.querySelector('#toast');
    toast.textContent = [detail.title, detail.message].filter(Boolean).join('. ');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.replaceChildren(), TOAST_MILLISECONDS);
});
window.addEventListener('hashchange', show);
show();
