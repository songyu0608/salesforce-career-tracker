const Navigate = Symbol('Navigate');
const GenerateUrl = Symbol('GenerateUrl');

let lastCall;

export const NavigationMixin = (Base) =>
    class extends Base {
        [Navigate](pageReference) {
            lastCall = { pageReference };
        }
        [GenerateUrl]() {
            return Promise.resolve('https://example.com');
        }
    };
NavigationMixin.Navigate = Navigate;
NavigationMixin.GenerateUrl = GenerateUrl;

/** 마지막 이동 요청. 테스트에서만 쓴다. */
export const getNavigateCalledWith = () => lastCall;
