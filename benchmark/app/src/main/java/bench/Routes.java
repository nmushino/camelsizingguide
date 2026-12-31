package bench;

import org.apache.camel.AggregationStrategy;
import org.apache.camel.Exchange;
import org.apache.camel.builder.RouteBuilder;
import org.springframework.stereotype.Component;

/** The three complexity levels of docs/benchmark-plan.md. */
@Component
public class Routes extends RouteBuilder {

    private static final String STUB = "{{stub.url}}?bridgeEndpoint=true";

    @Override
    public void configure() {
        from("platform-http:/simple?httpMethodRestrict=POST").routeId("simple")
            .to("direct:callStub")
            .unmarshal().jacksonXml()
            .marshal().json();

        from("platform-http:/medium?httpMethodRestrict=POST").routeId("medium")
            .to("direct:callStub")
            .unmarshal().jacksonXml()
            .marshal().json()
            .to("direct:callStub")
            .unmarshal().jacksonXml()
            .marshal().json();

        // JSON in, XML to the backend, XML back.
        from("direct:callStub").routeId("callStub")
            .unmarshal().json()
            .marshal().jacksonXml()
            .removeHeaders("CamelHttp*")
            .setHeader(Exchange.HTTP_METHOD, constant("POST"))
            .setHeader(Exchange.CONTENT_TYPE, constant("application/xml"))
            .to(STUB);

        // Large XML: split in streaming mode, transform each record, send once to a slow backend.
        AggregationStrategy append = (all, next) -> {
            StringBuilder out = all == null ? new StringBuilder("<records>") : all.getMessage().getBody(StringBuilder.class);
            out.append(next.getMessage().getBody(String.class));
            Exchange result = all == null ? next : all;
            result.getMessage().setBody(out);
            return result;
        };
        from("platform-http:/complex?httpMethodRestrict=POST").routeId("complex")
            .split().tokenizeXML("record").streaming().aggregationStrategy(append)
                .to("xslt:classpath:xslt/record.xsl")
            .end()
            .setBody(simple("${body}</records>"))
            .removeHeaders("CamelHttp*")
            .setHeader(Exchange.HTTP_METHOD, constant("POST"))
            .setHeader(Exchange.CONTENT_TYPE, constant("application/xml"))
            .to(STUB)
            .setBody(constant("ok"));
    }
}
