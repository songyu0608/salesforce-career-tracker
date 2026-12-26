import { TOAST } from './toast.js';

const Navigate = Symbol('Navigate');

/** 미리보기에는 레코드 페이지가 없으므로 이동하지 않고 안내만 한다. */
export const NavigationMixin = (Base) =>
    class extends Base {
        [Navigate]() {
            document.dispatchEvent(
                new CustomEvent(TOAST, {
                    detail: { title: 'Salesforce에서는 레코드 페이지가 열립니다' }
                })
            );
        }
    };
NavigationMixin.Navigate = Navigate;
