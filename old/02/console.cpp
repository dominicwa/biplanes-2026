// console.cpp: implementation of the console class.
//
//////////////////////////////////////////////////////////////////////

#include "console.h"

//////////////////////////////////////////////////////////////////////
// Construction/Destruction
//////////////////////////////////////////////////////////////////////

console::console(SDL_Surface *surface, char *text_map, int l_horiz, int l_vert)
{
	draw_surface	= surface;

	output_box		= new box(draw_surface);
	input_box		= new box(draw_surface);
	output_text		= new txt(draw_surface);
	input_text		= new txt(draw_surface);

	(*output_text).LoadMap(text_map, l_horiz, l_vert);
	(*input_text).LoadMap(text_map, l_horiz, l_vert);

	(*output_text).SetBufferText("Output", 0);
	(*input_text).SetBufferText(">", 0);
}

console::~console()
{
	//TODO : Clearup (delete all pointers!)
}

void console::AddOutputText(char *text)
{
	(*output_text).AddBufferText(text, 1);
}

void console::AddInputText(char *text)
{
	(*input_text).AddBufferText(text, 1);
}

void console::Draw(int screen_w, int screen_h)
{
	(*output_box).Draw(0,0,screen_w,screen_h/2);
	(*input_box).Draw(0,screen_h/2-(*input_text).GetLetterHeight(),screen_w,(*input_text).GetLetterHeight());
	
	(*output_text).Draw(0,0);
	(*input_text).Draw(0,screen_h/2-(*input_text).GetLetterHeight());
}

void console::Clear()
{
	(*output_box).Clear();
}