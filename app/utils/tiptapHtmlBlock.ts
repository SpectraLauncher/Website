import { Node, mergeAttributes } from '@tiptap/vue-3'

/**
 * HTML typed by hand, for what the toolbar has no button for: <center>,
 * <details>, an image floated beside text. The editor keeps it as plain text in
 * a code-like block; the server runs it through cleanHtml when it renders the
 * post, so the editor never has to trust it.
 */
declare module '@tiptap/vue-3' {
  interface Commands<ReturnType> {
    htmlBlock: {
      toggleHtmlBlock: () => ReturnType
    }
  }
}

export const HtmlBlock = Node.create({
  name: 'htmlBlock',
  group: 'block',
  content: 'text*',
  marks: '',
  code: true,
  defining: true,

  parseHTML() {
    return [{ tag: 'pre[data-html-block]', preserveWhitespace: 'full' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['pre', mergeAttributes(HTMLAttributes, { 'data-html-block': '' }), ['code', 0]]
  },

  addCommands() {
    return {
      toggleHtmlBlock: () => ({ commands }) => commands.toggleNode(this.name, 'paragraph'),
    }
  },
})
