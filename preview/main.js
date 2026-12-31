import '@lwc/synthetic-shadow';
import { createElement } from 'lwc';
import ApplicationBoard from 'c/applicationBoard';
import CareerDashboard from 'c/careerDashboard';
import InterviewPrep from 'c/interviewPrep';
import { INTERVIEW_ID, interviewTitle } from './platform/server.js';
import { TOAST } from './platform/toast.js';

const VIEWS = {
    '#dashboard': () => createElement('c-career-dashboard', { is: CareerDashboard }),
    '#board': () => createElement('c-application-board', { is: ApplicationBoard }),
    '#prep': (id) => {
        const element = createElement('c-interview-prep', { is: InterviewPrep });
        element.recordId = id;
        return element;
    }
};
const TOAST_MILLISECONDS = 4000;

function show() {
    const id = location.hash.startsWith('#prep/') ? location.hash.slice(6) : INTERVIEW_ID;
    const hash =
        location.hash.startsWith('#prep/') && interviewTitle(id)
            ? '#prep'
            : VIEWS[location.hash]
              ? location.hash
              : '#dashboard';
    const title = document.querySelector('#interview-title');
    title.hidden = hash !== '#prep';
    title.textContent = hash === '#prep' ? interviewTitle(id) : '';
    document.querySelector('#view').replaceChildren(VIEWS[hash](id));
    for (const link of document.querySelectorAll('.preview-bar a')) {
        if (link.hash === hash) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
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
