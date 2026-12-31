import { TOAST } from './toast.js';
import { interviewTitle } from './server.js';

const Navigate = Symbol('Navigate');

/** 면접은 해당 준비 목록으로 연결하고, 다른 레코드 작업은 실행 범위를 안내한다. */
export const NavigationMixin = (Base) =>
    class extends Base {
        [Navigate]({ attributes }) {
            if (interviewTitle(attributes.recordId)) {
                location.hash = '#prep/' + attributes.recordId;
                return;
            }
            document.dispatchEvent(
                new CustomEvent(TOAST, {
                    detail: {
                        title: '미리보기에서는 지원 추가와 일반 레코드 상세를 제공하지 않습니다.'
                    }
                })
            );
        }
    };
NavigationMixin.Navigate = Navigate;
