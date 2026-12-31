import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRecord, updateRecord, refreshApex } from './records.js';
import { INTERVIEW_ID, getBoard, getDashboard, moveStage, itemsFor, getItems } from './server.js';

test('dashboard preparation follows the checklist of each interview', async () => {
    const before = await getDashboard();
    const prepItems = itemsFor(INTERVIEW_ID);
    const open = prepItems.find((item) => !item.Is_Done__c);
    await updateRecord({ fields: { Id: open.Id, Is_Done__c: true } });
    await createRecord({
        fields: { Interview__c: INTERVIEW_ID, Name: '새 항목', Category__c: 'Question' }
    });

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

test('editing the second interview and refreshing its wire leaves the first checklist alone', async () => {
    const id = 'interview-2';
    const before = structuredClone(itemsFor(INTERVIEW_ID));
    let items;
    const adapter = new getItems(({ data }) => {
        items = data;
    });
    adapter.connect();
    try {
        adapter.update({ interviewId: id });
        assert.equal(items.filter((item) => item.Is_Done__c).length, 2);
        const fields = { Id: items[2].Id, Is_Done__c: true, Answer__c: '합성 답변' };
        await updateRecord({ fields });
        await createRecord({
            fields: { Interview__c: id, Name: '합성 항목', Category__c: 'Research' }
        });
        await refreshApex();
        assert.equal(items.length, 8);
        assert.equal(items[2].Answer__c, fields.Answer__c);
        const other = (await getDashboard()).interviews.find((interview) => interview.id === id);
        assert.equal(other.prepDone, 3);
        assert.equal(other.prepTotal, 8);
        assert.deepEqual(itemsFor(INTERVIEW_ID), before);
    } finally {
        adapter.disconnect();
    }
});

test('invalid moves leave the board untouched and reopened cards preserve their furthest stage', async () => {
    const before = await getBoard();
    const wishlist = before.cards.find((card) => card.stage === 'Wishlist');
    await assert.rejects(moveStage({ applicationId: wishlist.id, toStage: 'Offer' }), /허용되지/);
    assert.deepEqual(await getBoard(), before);
    const rejected = before.cards.find(
        (card) => card.stage === 'Rejected' && card.furthest === 'Interview'
    );
    await moveStage({ applicationId: rejected.id, toStage: 'Applied' });
    const reopened = (await getBoard()).cards.find((card) => card.id === rejected.id);
    assert.equal(reopened.stage, 'Applied');
    assert.equal(reopened.furthest, 'Interview');
});
