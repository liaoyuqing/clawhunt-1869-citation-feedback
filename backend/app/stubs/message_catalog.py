"""Assistant message and citation stub (S3-KB owns the real ones).

Only the identifiers the frontend mock also uses; anything else answers 404 so the
endpoint cannot be used to probe for arbitrary message ids.

Citations carry `can_view`: the citation service decides visibility, the API trims
the snippet, and the browser never receives the protected text at all.
"""

MESSAGES = {
    "msg-0001": {
        "owner_user_id": "user-1001",
        "citations": [
            {
                "ref_no": 1,
                "article_id": "kb-2201",
                "title": "会员场地预订退改规则",
                "category": "场馆运营",
                "version": 3,
                "updated_at": "2026-11-12",
                "has_newer": False,
                "new_version": None,
                "can_view": True,
                "snippet": "会员在活动开始前 48 小时取消预订的，订金全额退回；48 小时内取消收取两成手续费。",
            },
            {
                "ref_no": 2,
                "article_id": "kb-2202",
                "title": "招商线索分配与跟进时效",
                "category": "招商运营",
                "version": 2,
                "updated_at": "2026-11-06",
                "has_newer": True,
                "new_version": 3,
                "can_view": True,
                "snippet": "线索分配后 24 小时内必须完成首次触达，超时由主管重新分配。",
            },
            {
                "ref_no": 3,
                "article_id": "kb-2203",
                "title": "重点客户报价审批口径",
                "category": "商务合同",
                "version": 1,
                "updated_at": "2026-10-28",
                "has_newer": False,
                "new_version": None,
                "can_view": True,
                "snippet": "年度合同金额超过 50 万元的折扣需商务负责人与财务双签。",
            },
            {
                "ref_no": 4,
                "article_id": "kb-2204",
                "title": "内部结算与分成比例",
                "category": "财务结算",
                "version": 5,
                "updated_at": "2026-11-18",
                "has_newer": False,
                "new_version": None,
                "can_view": False,
                "snippet": "平台与场地方的季度分成按 7 比 3 结算，差额部分在下季度首月冲抵。",
            },
        ],
    },
    "msg-0002": {"owner_user_id": "user-1002", "citations": []},
    "msg-0003": {"owner_user_id": "user-1001", "citations": []},
}


def message_exists(message_id: str) -> bool:
    return message_id in MESSAGES


def owner_of(message_id: str) -> str | None:
    entry = MESSAGES.get(message_id)
    return entry["owner_user_id"] if entry else None


def citations_of(message_id: str) -> list[dict]:
    entry = MESSAGES.get(message_id)
    return list(entry["citations"]) if entry else []
