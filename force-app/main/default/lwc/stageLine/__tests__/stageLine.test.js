import { createElement } from 'lwc';
import StageLine from 'c/stageLine';

const STATIONS = [
    {
        stage: 'Applied',
        label: '지원 완료',
        currentCount: 2,
        reachedCount: 8,
        passRate: null,
        averageDays: 4.5
    },
    {
        stage: 'Screening',
        label: '서류 심사',
        currentCount: 0,
        reachedCount: 6,
        passRate: 75,
        averageDays: null
    }
];

function render() {
    const element = createElement('c-stage-line', { is: StageLine });
    element.stations = STATIONS;
    document.body.appendChild(element);
    return element;
}

describe('c-stage-line', () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    it('keeps the stage order and marks empty stages', () => {
        const stations = [...render().shadowRoot.querySelectorAll('[data-stage]')];

        expect(stations.map((node) => node.dataset.stage)).toEqual(['Applied', 'Screening']);
        expect(stations[0].querySelector('.stop_occupied').textContent).toBe('2');
        expect(stations[1].querySelector('.stop_occupied')).toBeNull();
    });

    it('shows the pass rate only when it can be calculated', () => {
        const stations = render().shadowRoot.querySelectorAll('[data-stage]');

        expect(stations[0].querySelector('.rate')).toBeNull();
        expect(stations[1].querySelector('.rate').textContent).toBe('75%');
    });

    it('describes each station for screen readers', () => {
        const stations = render().shadowRoot.querySelectorAll('[data-stage]');

        expect(stations[1].querySelector('.slds-assistive-text').textContent).toBe(
            '서류 심사: 현재 0건, 누적 6건, 이전 단계에서 75% 통과'
        );
    });

    it('is accessible', async () => {
        await expect(render()).toBeAccessible();
    });
});
