# -*- coding: utf-8 -*-
"""只读导出 ChristmasTree 的留言数据（CSV / JSON / Markdown）。

在服务器上运行：
    python export_messages.py <输出目录>
默认数据库路径 C:\\apps\\ChristmasTree\\data\\app.db，可用 --db 覆盖。
数据库以只读 URI 打开，不会修改线上数据。
"""
import argparse
import csv
import json
import os
import sqlite3
import sys
from datetime import datetime, timedelta, timezone

TZ = timezone(timedelta(hours=8))
SEALED = {0: "否", 1: "是"}


def fmt_ts(ts):
    if not ts:
        return ""
    return datetime.fromtimestamp(int(ts), TZ).strftime("%Y-%m-%d %H:%M:%S")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outdir")
    ap.add_argument("--db", default=r"C:\apps\ChristmasTree\data\app.db")
    args = ap.parse_args()

    uri = "file:{}?mode=ro".format(args.db.replace("\\", "/"))
    conn = sqlite3.connect(uri, uri=True)
    conn.row_factory = sqlite3.Row

    users = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM users")}
    rows = conn.execute(
        """
        SELECT m.*, u.nickname AS owner_name, u.tree_slug AS owner_slug
        FROM messages m
        LEFT JOIN users u ON u.id = m.tree_owner
        ORDER BY m.created_at ASC, m.rowid ASC
        """
    ).fetchall()

    now = int(datetime.now(tz=TZ).timestamp())
    records = []
    for r in rows:
        author = users.get(r["author_id"]) if r["author_id"] else None
        sealed = bool(r["sealed"])
        unlock_at = r["unlock_at"] or 0
        records.append({
            "id": r["id"],
            "created_at": fmt_ts(r["created_at"]),
            "owner_name": r["owner_name"] or "(已删除用户)",
            "owner_slug": r["owner_slug"] or "",
            "author_name": r["name"],
            "author_account": author["nickname"] if author else ("匿名" if r["anon_id"] else ""),
            "text": r["text"],
            "color": r["color"],
            "sealed": "是" if sealed else "否",
            "unlock_at": fmt_ts(unlock_at) if sealed else "",
            "unlocked": ("" if not sealed else ("已解锁" if now >= unlock_at else "未解锁")),
        })

    os.makedirs(args.outdir, exist_ok=True)
    stamp = datetime.now(tz=TZ).strftime("%Y%m%d-%H%M%S")

    # CSV（带 BOM，Excel 直接打开不乱码）
    csv_path = os.path.join(args.outdir, "messages-%s.csv" % stamp)
    with open(csv_path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(records[0].keys()) if records else [
            "id", "created_at", "owner_name", "owner_slug", "author_name",
            "author_account", "text", "color", "sealed", "unlock_at", "unlocked"])
        w.writeheader()
        w.writerows(records)

    # JSON（原始、便于二次处理）
    json_path = os.path.join(args.outdir, "messages-%s.json" % stamp)
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump({
            "exported_at": fmt_ts(now),
            "total": len(records),
            "trees": len({r["tree_owner"] for r in rows}),
            "messages": records,
        }, f, ensure_ascii=False, indent=2)

    # Markdown（按树分组，方便直接阅读）
    md_path = os.path.join(args.outdir, "messages-%s.md" % stamp)
    by_tree = {}
    for rec, raw in zip(records, rows):
        by_tree.setdefault(rec["owner_name"], []).append(rec)
    with open(md_path, "w", encoding="utf-8") as f:
        f.write("# 圣诞树留言导出\n\n")
        f.write("导出时间：%s（北京时间）\n\n" % fmt_ts(now))
        f.write("共 %d 条留言，来自 %d 棵树。\n\n" % (len(records), len({r["tree_owner"] for r in rows})))
        for owner, recs in by_tree.items():
            f.write("## %s 的树（%d 条）\n\n" % (owner, len(recs)))
            for rec in recs:
                f.write("- **%s** · %s" % (rec["author_name"], rec["created_at"]))
                if rec["sealed"] == "是":
                    f.write(" · 🕰 时间胶囊 %s" % rec["unlocked"])
                f.write("\n  > %s\n" % rec["text"].replace("\n", "\n  > "))
            f.write("\n")

    print("CSV:", csv_path)
    print("JSON:", json_path)
    print("MD:", md_path)
    print("TOTAL:", len(records))


if __name__ == "__main__":
    main()
