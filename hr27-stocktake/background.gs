// The existing private deployment and receiveHR27 own the sheet and its deduplication.
function doPost(request) {
  const reply = {channel: PB_CHANNEL, sheet: PB_SHEET, tab: PB_TAB, ok: false};
  try {
    const post = request && request.postData;
    if (!post || !/^application\/json(?:\s*;|$)/i.test(post.type) ||
        !post.contents || post.contents.length > 8192) throw Error('请求格式无效');
    const body = JSON.parse(post.contents);
    if (!body || body.channel !== PB_CHANNEL || body.sheet !== PB_SHEET ||
        typeof body.nonce !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.nonce)) throw Error('请求标识无效');
    reply.nonce = body.nonce;
    if (body.op === 'check') {
      checkHR27Connection();
    } else if (body.op === 'write') {
      const saved = receiveHR27(body.event);
      reply.id = saved.id;
      reply.row = saved.row;
    } else {
      throw Error('不支持的请求');
    }
    reply.ok = true;
  } catch (error) {
    reply.message = String(error.message || '盘点表未确认').slice(0, 240);
  }
  return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}
