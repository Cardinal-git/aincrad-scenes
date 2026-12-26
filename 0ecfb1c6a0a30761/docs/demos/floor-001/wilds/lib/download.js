// 下載一個檔。伺服器說沒有（404、500）也要當成沒載到，不然後面會拿錯誤頁的內容去解，錯得看不懂。
export async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`fetch ${response.status} ${new URL(url).pathname}`);
  return response;
}
