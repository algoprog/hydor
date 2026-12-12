---
title: 就为这个“o”，也值得按一下 Tab
description: 打到“Docu”，接下来可能是英语，也可能是西班牙语。Hydor 会在你的电脑上根据上下文，猜出这个词的后半截。
date: 2026-11-23
tags: 词语建议, 研究
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: 玻璃做的 Tab 键里盛满了泛着蓝绿光的水。
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Backspace. O. Space.

如果你上午写英语，下午写西班牙语，这几个键怎么按，手指大概早就记住了。你本想打“documento”，打到一半图个省事，选了建议的词，结果却是“document”后面跟着一个空格。

就为了一个元音字母，还真够折腾的。

[Hydor](/) 是一款让你和 AI 智能体一起工作的应用。在里面写消息时，一个词还没打完，剩下的字母就可能以灰色显示出来。看看下面的西班牙语例子，打到“docu”时会发生什么。这时候，以“Buenos días”开头的这句话，模型已经读了大半。跟着冒出来的是“mento”，连最后那个 o 都没落下。

<!-- figure: typing -->

轻按一下 <kbd>Tab</kbd> 就能接着打下一个词了。假如你还想加一句“por favor”，逗号刚一敲下去，刚才补词时顺带加上的空格就悄悄消失了。一次 Backspace 都不用按，“documento, por favor”就打好了。

## 自动补全还得知道什么时候该安静

换个很常见的开头，“Thank you for your”。Help? Patience? Time? 你大概一口气就能想出十二种结尾。自动补全系统得判断，这么多种可能，有没有哪一个值得打断你一下？

Hydor 的词语建议由 [Grayling](https://github.com/algoprog/grayling) 提供。它要做两次判断。先根据你已经打出的字母选一个合适的补全结果，再看模型对这个结果有没有足够的把握，决定要不要显示。

在[小模型的示例](https://huggingface.co/algoprog/grayling-49m)里，“mento”得了 **0.77** 分。接在“Thank you for your”后面的候选词“help.”只得了 **0.06** 分。单独使用这个模型时，默认的显示阈值是 **0.24**。所以第二次，你只会看到光标在闪。

小模型有 4880 万个参数。机器要是还有余力再跑一个模型，Grayling 也可以用上 Qwen3.5-0.8B。两个模型共用同一个分词器，一个词切出来的片段完全相同，各自都能给这些片段算出概率。Grayling 把两者的预测混合起来时，每一步给哪个模型多大权重，都由训练出来的门控机制决定。

这一切都在你的电脑上发生。你可以把请求换个说法，也可以整段删掉。按下“**发送**”，消息就会发给你选的模型。

试着用两种语言请人帮同一个小忙。看看每种语言写到哪儿，你的小指就开始找 Tab 键了。
