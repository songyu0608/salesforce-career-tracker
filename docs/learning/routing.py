"""Preview the fictional routing rule in memory. No Salesforce calls."""

import argparse
import json
from pathlib import Path


def load_cases():
    path = Path(__file__).with_name("cases.json")
    return json.loads(path.read_text(encoding="utf-8"))


def route(requests, caps):
    """Return one route per request in input order. Units are whole 만 원."""
    routes = []
    for row in requests:
        cap = caps.get(row["region"])
        amount = row["amount"]
        if cap is None or cap <= 0 or amount is None or amount <= 0:
            routes.append("HOLD")
        elif amount > cap:
            routes.append("CENTRAL")
        else:
            routes.append("LOCAL")
    return routes


def main():
    parser = argparse.ArgumentParser(description="합성 서비스 요청의 제출 경로 미리 보기")
    parser.add_argument("--north-cap", type=int, help="N 한도만 임시 변경 (만 원)")
    args = parser.parse_args()
    cases = load_cases()
    caps = cases["caps"]
    if args.north_cap is not None:
        caps["N"] = args.north_cap

    requests = cases["requests"]
    routes = route(requests, caps)
    print("KEY  REGION  AMOUNT  CAP  ROUTE")
    for row, result in zip(requests, routes):
        cap = caps.get(row["region"])
        amount = row["amount"]
        print(f"{row['key']:4} {row['region']:6}  "
              f"{amount if amount is not None else '-':>6}  "
              f"{cap if cap is not None else '-':>3}  {result}")
    print("  ".join(f"{name}={routes.count(name)}"
                    for name in ("LOCAL", "CENTRAL", "HOLD")))


if __name__ == "__main__":
    main()
