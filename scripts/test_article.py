import unittest
from article import ArticleText, validate_draft, compose
class ArticleTests(unittest.TestCase):
    def setUp(self):
        self.body="The company announced a new model for public research and local experimentation. The model accepts images and text and the announcement describes several supported tools. The authors explain that real-world performance still needs independent testing."
        self.draft={"title":"Un modelo para la investigación y el trabajo local",
          "summary":"La compañía presenta un modelo que admite texto e imágenes y que está pensado para la investigación pública. El anuncio describe herramientas compatibles para explorar sus posibilidades.",
          "impact":"La novedad puede facilitar el trabajo con información visual, aunque las personas deben evaluar la precisión y las limitaciones antes de utilizarlo.",
          "sections":[{"heading":"Qué se anunció","text":"La presentación describe un sistema que procesa entradas de texto e imágenes y que se puede estudiar con distintas herramientas. La empresa orienta el lanzamiento a la investigación y la experimentación local."},{"heading":"Qué falta comprobar","text":"El artículo reconoce la necesidad de realizar pruebas independientes del comportamiento en situaciones reales. Esto significa que los resultados comunicados deben interpretarse como información de sus autores y no como una garantía."}],
          "evidence":["The company announced a new model for public research and local experimentation","The authors explain that real-world performance still needs independent testing"]}
    def test_extract(self):
        p=ArticleText();p.feed("<nav><p>"+self.body+"</p></nav><h1>Test</h1><p>"+self.body+"</p><footer><p>"+self.body+"</p></footer>")
        self.assertEqual(p.body(),self.body)
    def test_valid(self):
        self.assertEqual(validate_draft(self.draft,self.body)["title"],self.draft["title"])
    def test_bad_evidence(self):
        self.draft["evidence"][0]="This sentence is absent from the article entirely."
        with self.assertRaises(ValueError):validate_draft(self.draft,self.body)
    def test_number(self):
        self.draft["summary"]+=" Ofrece 999 opciones."
        with self.assertRaises(ValueError):validate_draft(self.draft,self.body)
    def test_no_body(self):
        with self.assertRaises(ValueError):compose({"title":"Test","sourceName":"Test"},"Short")
if __name__=="__main__":unittest.main()
