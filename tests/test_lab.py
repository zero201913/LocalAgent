import unittest
from tempfile import TemporaryDirectory
from lab import Lab, read


class FeedbackTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.lab = Lab(tmp.name)

    def save(self, text, label='物流咨询', revision=0):
        return self.lab.change('save', dict(text=text, predicted='服务投诉',
                                            label=label, revision=revision))

    def test_reserved(self):
        for split in ('train', 'valid', 'test'):
            with self.subTest(split=split), self.assertRaises(ValueError):
                self.save('  ' + read(split)[0]['text'] + '！？')
        self.assertFalse(self.lab.view()['feedback'])

    def test_update(self):
        self.save('包裹 还在转运站')
        self.save('包裹还在转运站！', '服务投诉', 1)
        rows = Lab(self.lab.folder).view()['feedback']
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['label'], '服务投诉')

    def test_stale(self):
        self.save('请查查包裹现在在哪个中转点')
        with self.assertRaises(ValueError):
            self.save('另一条旧页面的数据')

    def test_invalid(self):
        with self.assertRaises(ValueError):
            self.save('测试留言', '未知')
        for op in ('train', 'activate'):
            with self.assertRaises(ValueError):
                self.lab.change(op, dict(id='../', revision=0))
        self.assertEqual(self.lab.view()['active'], 'base')
