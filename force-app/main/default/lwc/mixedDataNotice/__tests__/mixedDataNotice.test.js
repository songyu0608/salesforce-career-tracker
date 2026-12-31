import { createElement } from 'lwc';
import MixedDataNotice from 'c/mixedDataNotice';

describe('c-mixed-data-notice', () => {
    it('warns against sharing the screen', async () => {
        const element = createElement('c-mixed-data-notice', { is: MixedDataNotice });
        document.body.appendChild(element);

        expect(element.shadowRoot.querySelector('[role="alert"]').textContent).toContain(
            '공유하지 마세요'
        );
        await expect(element).toBeAccessible();
    });
});
