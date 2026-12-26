import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRecord, updateRecord } from './records.js';
import { INTERVIEW_ID, getBoard, getDashboard, moveStage, prepItems } from './server.js';

test('dashboard preparation follows the checklist of each interview', async () => {
    const before = await getDashboard();
    const open = prepItems.find((item) => !item.Is_Done__c);
    await updateRecord({ fields: { Id: open.Id, Is_Done__c: true } });
    await createRecord({ fields: { Name: '새 항목', Category__c: 'Question' } });

    const after = await getDashboard();

    const [opened, other] = after.interviews;
    assert.equal(opened.id, INTERVIEW_ID);
    assert.equal(opened.prepDone, prepItems.filter((item) => item.Is_Done__c).length);
    assert.equal(opened.prepTotal, prepItems.length);
    assert.deepEqual(other, before.interviews[1]);
});

test('closing an application removes its interview and reminders', async () => {
    const { cards } = await getBoard();
    const card = cards.find(({ nextInterviewAt }) => nextInterviewAt);
    const before = (await getDashboard()).reminders;
    assert.ok(before.some(({ type }) => type === 'Interview'));

    await moveStage({ applicationId: card.id, toStage: 'Withdrawn' });

    const dashboard = await getDashboard();
    assert.equal(dashboard.interviews.length, 1);
    assert.equal(dashboard.interviewsThisWeek, 1);
    assert.deepEqual(
        dashboard.reminders,
        before.filter(({ type }) => type !== 'Interview')
    );
    const moved = (await getBoard()).cards.find(({ id }) => id === card.id);
    assert.equal(moved.nextInterviewAt, undefined);
});
