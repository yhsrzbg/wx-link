import assert from "node:assert/strict";
import test from "node:test";
import { WxLinkClient, sendMessage } from "../dist/index.js";

const id = "18446744073709551615";
const text = { toUserId: "peer", text: "hello" };

function mock(...responses) {
  const requests = [];
  const client = new WxLinkClient({
    token: "test",
    fetchImpl: async (_, init) => {
      requests.push(JSON.parse(init.body));
      assert.ok(responses.length);
      return new Response(responses.shift());
    },
  });
  return { client, requests };
}

test("poll preserves uint64 IDs, partial quotes, strings and ordinary numbers", async () => {
  const quote = { start: "a", end: "b", startindex: 0, endindex: 1, quotemd5: "hash" };
  const body = 'quoted "message_id":123';
  const { client } = mock(`{"msgs":[{"message_id":${id},"seq":1,"item_list":[
    {"msg_id":${id},"ref_msg":{"svr_id":${id},"partial_text":${JSON.stringify(quote)}},
     "text_item":{"text":${JSON.stringify(body)}}}]},{"message_id":"001"},{"message_id":0}]}`);
  const { msgs } = await client.poll();
  assert.deepEqual(msgs.map(m => m.message_id), [id, "001", "0"]);
  assert.equal(msgs[0].seq, 1);
  const item = msgs[0].item_list[0];
  assert.equal(item.msg_id, id);
  assert.deepEqual(item.ref_msg, { svr_id: id, partial_text: quote });
  assert.equal(item.text_item.text, body);
});

test("sendMessage returns raw protocol fields with a lossless ID", async () => {
  const { client } = mock(`{"ret":0,"message_id":${id}}`);
  assert.deepEqual(await sendMessage(client.ctx, {}), { ret: 0, message_id: id });
});

test("text keeps client ID and exposes optional server ID", async () => {
  const { client, requests } = mock(`{"message_id":${id}}`, '{"ret":0}');
  const result = await client.sendText(text);
  assert.ok(result.messageId);
  assert.equal(result.messageId, requests[0].msg.client_id);
  assert.equal(result.serverMessageId, id);
  assert.equal((await client.sendText(text)).serverMessageId, undefined);
});

test("caption and media return IDs for the same final item", async () => {
  const { client, requests } = mock('{"message_id":1}', `{"message_id":${id}}`);
  const result = await client.sendMedia("peer", { type: 2 }, undefined, "caption");
  assert.equal(result.messageId, requests[1].msg.client_id);
  assert.equal(result.serverMessageId, id);
});

test("HTTP 200 does not mask failures", async () => {
  for (const [raw, error] of [
    ['{"ret":-1,"errmsg":"denied"}', /ret=-1.*denied/],
    ['{"ret":0,"errcode":-14}', /errcode=-14/],
    ["", /empty response/], ["   ", /empty response/],
    ["null", /invalid response/], ["bad", SyntaxError],
  ]) {
    await assert.rejects(mock(raw).client.sendText(text), error);
  }
});

test("chunking stops on rejection and retains count on success", async () => {
  const { client, requests } = mock("{}", '{"ret":1}');
  await assert.rejects(client.sendTextChunked("peer", "abc", undefined, 1), /ret=1/);
  assert.equal(requests.length, 2);
  assert.equal(await mock("{}", "{}").client.sendTextChunked("peer", "ab", undefined, 1), 2);
});
