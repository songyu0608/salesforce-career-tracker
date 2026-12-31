import { LightningElement, api } from 'lwc';

/** sfdx-lwc-jest에 아직 없는 lightning-select 대역 */
export default class Select extends LightningElement {
    @api label;
    @api options;
    @api value;
}
