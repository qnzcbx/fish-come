// 历史编号仍使用原实验室，生活动作页按需装配道具。
if (new URLSearchParams(location.search).has("life")) void import("./daily");
else void import("./studio");
