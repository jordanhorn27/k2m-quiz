<?php
/**
 * Keys To Monterey home match quiz: [k2m_quiz] shortcode.
 *
 * Add this to your custom theme's functions.php (or include this file from it).
 * Then put [k2m_quiz] in any page, or call echo do_shortcode('[k2m_quiz]'); in a template.
 *
 * Optional: [k2m_quiz src="homepage"] tags leads from that spot so you can tell
 * which page they came from in the dashboard.
 */
function k2m_quiz_shortcode( $atts ) {
	$atts = shortcode_atts( array( 'src' => '' ), $atts, 'k2m_quiz' );
	$src  = preg_replace( '/[^a-z0-9-]/', '', strtolower( $atts['src'] ) );

	wp_enqueue_script( 'k2m-quiz-embed', 'https://quiz.keys2monterey.com/embed.js', array(), null, array( 'strategy' => 'async', 'in_footer' => true ) );

	return '<div class="k2m-quiz"' . ( $src ? ' data-src="' . esc_attr( $src ) . '"' : '' ) . '></div>';
}
add_shortcode( 'k2m_quiz', 'k2m_quiz_shortcode' );
