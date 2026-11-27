# 艾瑟蘭看板維護與完整存檔同步

正式遊戲完整存檔成功後，同一輪執行本儲存庫同步。正式完整存檔的檔案庫回執與GH成功回執分開回報。

1. 讀最新main與《20_GitHub看板同步補充規則_V1.md》。收齊同批03、06、07、08、12、20、21、22、23九份正式來源。本文的編號以當次來源用途為準，07為產權、08為工程研究。
2. 從最新main工作副本執行 `node scripts/import-sources.mjs --sources 本批來源資料夾 --previous 上次latest.json --output data/latest.json`。匯入器保存九份完整原文、版本、日期、SHA-256及現況覆蓋，不只改日期或近期摘要。
3. 本次新增的 `data/sources/` 封包與 `data/latest.json` 必須同一提交。依舊ID保留舊結構化歷史；新網站以來源全文呈現，舊結構資料不作當前狀態。
4. 執行 `node scripts/check-gh-sync.mjs 上次latest.json data/latest.json` 及 `node scripts/check-source-snapshot.mjs data/latest.json`，再將候選提交至gh-sync分支，等待GH save data check成功。
5. main仍是起始SHA時，禁止強推，將候選快轉至main；若main有新提交，重新合併並檢查。讀回manifest及九份封包，確認同版本、日期及雜湊。確認Publish verified dashboard成功，再回報網站上線。
6. 缺來源、無權限或任何校驗／部署失敗，在當次操作修正可恢復錯誤並重試。保留待同步批次和GH計數，明確報錯。GitHub Actions無法主動讀取尚未提供的遊戲對話或檔案庫，執行完整存檔的遊戲對話負責提交這批來源。

網站維護操作依正式存檔原值保留遊戲時間及計數器。玩家的瀏覽器待辦使用既有localStorage，來源重建不清除該儲存。
