import React, { useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { translateUiPhrase } from '../../i18n/phraseDictionary';
import type { LanguageCode } from '../../i18n/languages';

const originalTextMap = new WeakMap<Text, string>();
const originalPlaceholderMap = new WeakMap<Element, string>();
const originalTitleMap = new WeakMap<Element, string>();

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'SVG', 'NOSCRIPT']);

function isInsideSkippedContainer(node: Node | null): boolean {
  let curr: Node | null = node;
  while (curr && curr !== document.body) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const el = curr as HTMLElement;
      if (
        SKIP_TAGS.has(el.tagName) ||
        el.isContentEditable ||
        el.hasAttribute('data-no-translate') ||
        el.classList.contains('notranslate')
      ) {
        return true;
      }
    }
    curr = curr.parentNode;
  }
  return false;
}

function processTextNode(textNode: Text, lang: LanguageCode) {
  if (!textNode.nodeValue || !textNode.nodeValue.trim()) return;
  if (isInsideSkippedContainer(textNode.parentNode)) return;

  if (!originalTextMap.has(textNode)) {
    originalTextMap.set(textNode, textNode.nodeValue);
  }
  const orig = originalTextMap.get(textNode)!;

  if (lang === 'vi') {
    if (textNode.nodeValue !== orig) {
      textNode.nodeValue = orig;
    }
    return;
  }

  const translated = translateUiPhrase(orig, lang);
  if (translated && textNode.nodeValue !== translated) {
    textNode.nodeValue = translated;
  }
}

function processElementAttrs(el: Element, lang: LanguageCode) {
  if (isInsideSkippedContainer(el)) return;

  // Placeholder
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const currentPh = el.getAttribute('placeholder');
    if (currentPh) {
      if (!originalPlaceholderMap.has(el)) {
        originalPlaceholderMap.set(el, currentPh);
      }
      const origPh = originalPlaceholderMap.get(el)!;
      if (lang === 'vi') {
        if (currentPh !== origPh) el.setAttribute('placeholder', origPh);
      } else {
        const translatedPh = translateUiPhrase(origPh, lang);
        if (translatedPh && currentPh !== translatedPh) {
          el.setAttribute('placeholder', translatedPh);
        }
      }
    }
  }

  // Title tooltip
  const currentTitle = el.getAttribute('title');
  if (currentTitle) {
    if (!originalTitleMap.has(el)) {
      originalTitleMap.set(el, currentTitle);
    }
    const origTitle = originalTitleMap.get(el)!;
    if (lang === 'vi') {
      if (currentTitle !== origTitle) el.setAttribute('title', origTitle);
    } else {
      const translatedTitle = translateUiPhrase(origTitle, lang);
      if (translatedTitle && currentTitle !== translatedTitle) {
        el.setAttribute('title', translatedTitle);
      }
    }
  }
}

function walkAndTranslate(root: Node, lang: LanguageCode) {
  if (root.nodeType === Node.TEXT_NODE) {
    processTextNode(root as Text, lang);
    return;
  }

  if (root.nodeType !== Node.ELEMENT_NODE && root !== document.body) return;

  if (root.nodeType === Node.ELEMENT_NODE) {
    processElementAttrs(root as Element, lang);
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node.nodeType === Node.TEXT_NODE) {
      processTextNode(node as Text, lang);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      processElementAttrs(node as Element, lang);
    }
  }
}

/**
 * Layer-2 automatic UI phrase translator.
 * Safely translates static Vietnamese UI labels in secondary modules while
 * restoring exact originals when switching back to Vietnamese.
 */
export const UiAutoTranslator: React.FC = () => {
  const { language } = useLanguage();

  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;

    let rafId: number | null = null;
    const runSweep = () => {
      rafId = null;
      walkAndTranslate(root, language);
    };

    // Initial sweep
    runSweep();

    if (language === 'vi') {
      return;
    }

    const observer = new MutationObserver((mutations) => {
      let needsSweep = false;
      for (const m of mutations) {
        if (m.type === 'childList' && m.addedNodes.length > 0) {
          needsSweep = true;
          break;
        }
      }
      if (needsSweep && rafId === null) {
        rafId = window.requestAnimationFrame(runSweep);
      }
    });

    observer.observe(root, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [language]);

  return null;
};
