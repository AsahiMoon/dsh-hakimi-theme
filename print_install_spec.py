"""打印「可被 DSH 直接更新」的安装规格。

为什么需要这个脚本
------------------
DSH 的「插件」页有一个更新按钮，但它**只对特定形态的安装生效**。
判定在 `dsh-plugin-manager` 的 `pinnedGitOrigin()` 里：源的 `#` 之后必须
**恰好是一个完整的 40 位 commit**。

  ✘ github:AsahiMoon/dsh-hakimi-theme            没有 commit
  ✘ github:AsahiMoon/dsh-hakimi-theme#main       分支名不行
  ✘ github:AsahiMoon/dsh-hakimi-theme#v1.1.0     tag 也不行
  ✔ github:AsahiMoon/dsh-hakimi-theme#<40位sha>  只有这种

换成 `link:` 本地目录安装则完全不提供更新。
所以每次发版后，用本脚本生成新规格并发给用户。

用法
----
    python print_install_spec.py            # 读当前 git HEAD
    python print_install_spec.py v1.1.0     # 读指定 tag/ref
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OWNER_REPO = "AsahiMoon/dsh-hakimi-theme"


def git(*args: str) -> str:
    out = subprocess.run(
        ["git", *args], cwd=ROOT, capture_output=True, text=True, check=True
    )
    return out.stdout.strip()


def main() -> None:
    ref = sys.argv[1] if len(sys.argv) > 1 else "HEAD"
    sha = git("rev-parse", ref)
    if len(sha) != 40:
        raise SystemExit(f"{ref} 解析出的不是完整 commit：{sha}")

    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    shorthand = f"github:{OWNER_REPO}#{sha}"
    url = f"git+https://github.com/{OWNER_REPO}.git#{sha}"

    print(f"版本    : {version}")
    print(f"ref     : {ref}")
    print(f"commit  : {sha}")
    print()
    print("可以被 DSH 直接更新的安装规格（二选一）：")
    print(f"  {shorthand}")
    print(f"  {url}")
    print()
    print("发给已装用户的升级步骤：")
    print("  1. 设置 →「插件」→ 找到 哈基米星轨皮肤")
    print("  2. 点「更新」——它会从上面这个 commit 重新安装，版本号随之变化")
    print("  3. 若列表里没有更新按钮，说明当初是用本地路径（link:）装的：")
    print("     先「移除」，再用上面的规格重新「添加插件」，之后就有更新按钮了")


if __name__ == "__main__":
    main()
