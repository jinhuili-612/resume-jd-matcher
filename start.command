#!/bin/bash
cd "$(dirname "$0")"
# 延迟 3 秒等服务器起来，再自动打开网页
( sleep 3 && open "http://localhost:3000" ) &
# 前台启动服务器：窗口保持打开，服务器持续运行
npm start
