export const TOAST = 'lightning__showtoast';

export class ShowToastEvent extends CustomEvent {
    constructor(detail) {
        super(TOAST, { composed: true, cancelable: true, bubbles: true, detail });
    }
}
