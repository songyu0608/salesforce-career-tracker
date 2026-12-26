import { LightningElement, api } from 'lwc';

/** 전형 단계를 노선도로 보여 준다. 원은 현재 위치, 선 위 숫자는 이전 단계에서 넘어온 비율이다. */
export default class StageLine extends LightningElement {
    @api stations = [];

    get stops() {
        return this.stations.map((station) => {
            const hasRate = station.passRate !== null && station.passRate !== undefined;
            const hasDays = station.averageDays !== null && station.averageDays !== undefined;
            return {
                ...station,
                hasRate,
                rateText: `${station.passRate}%`,
                daysText: hasDays ? `평균 ${station.averageDays}일` : '기록 없음',
                occupied: station.currentCount > 0,
                description:
                    `${station.label}: 현재 ${station.currentCount}건, 누적 ${station.reachedCount}건` +
                    (hasRate ? `, 이전 단계에서 ${station.passRate}% 통과` : '')
            };
        });
    }
}
